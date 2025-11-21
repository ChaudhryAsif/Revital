using Microsoft.AspNetCore.Mvc;

namespace HrManagement.WebApi
{
    [Route("api/[controller]")]
    [ApiController]
    public class MediaController : ControllerBase
    {
        private readonly IWebHostEnvironment _environment;

        public MediaController(IWebHostEnvironment environment)
        {
            _environment = environment;
        }

        [HttpGet("folders")]
        public IActionResult GetFolders()
        {
            var mediaPath = Path.Combine(_environment.WebRootPath, "media");

            if (!Directory.Exists(mediaPath))
            {
                Directory.CreateDirectory(mediaPath);
            }

            // ✅ Get all folders EXCEPT "All" (filter it out)
            var folders = Directory.GetDirectories(mediaPath)
                .Select(d => new DirectoryInfo(d))
                .Where(d => !string.Equals(d.Name, "All", StringComparison.OrdinalIgnoreCase)) // ✅ Exclude "All" folder
                .Select(d => new FolderInfo
                {
                    name = d.Name,
                    fileCount = Directory.GetFiles(d.FullName, "*.*", SearchOption.AllDirectories)
                        .Where(f => IsImageFile(f)).Count()
                })
                .ToList();

            // ✅ Calculate total file count dynamically
            var totalFileCount = folders.Sum(f => f.fileCount);

            // ✅ Add virtual "All" folder at the beginning
            var allFolders = new List<FolderInfo>
            {
                new FolderInfo { name = "All", fileCount = totalFileCount }
            };
            allFolders.AddRange(folders);

            return Ok(allFolders);
        }

        [HttpGet("files")]
        public IActionResult GetFiles([FromQuery] string folder = "my-media")
        {
            // ✅ FIXED: Handle "All" folder request - return files from all folders
            if (string.Equals(folder, "All", StringComparison.OrdinalIgnoreCase))
            {
                return GetAllFiles();
            }

            // ✅ FIXED: Only use one level - either media/my-media or media/backgrounds
            var folderPath = Path.Combine(_environment.WebRootPath, "media", folder);

            // ✅ PREVENT creating "All" folder physically
            if (!Directory.Exists(folderPath))
            {
                Directory.CreateDirectory(folderPath);
                return Ok(new List<object>());
            }

            // ✅ FIXED: Search recursively to find images even in nested folders
            var files = Directory.GetFiles(folderPath, "*.*", SearchOption.AllDirectories)
                .Where(f => IsImageFile(f))
                .Select(f => new FileInfo(f))
                .Select(f => new
                {
                    name = f.Name,
                    path = f.FullName,
                    // ✅ FIXED: Generate correct URL path
                    url = $"/media/{folder}/{GetRelativePath(folderPath, f.FullName)}",
                    size = f.Length,
                    created = f.CreationTime
                })
                .ToList();

            return Ok(files);
        }

        [HttpPost("create-folder")]
        public IActionResult CreateFolder([FromBody] CreateFolderRequest request)
        {
            // ✅ PREVENT creating "All" folder
            if (string.Equals(request.Name, "All", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Cannot create folder named 'All'. This name is reserved." });
            }

            // ✅ FIXED: Create folder directly under media/{storage} not nested
            var folderPath = Path.Combine(_environment.WebRootPath, "media", request.Name);

            if (Directory.Exists(folderPath))
            {
                return BadRequest(new { message = "Folder already exists" });
            }

            Directory.CreateDirectory(folderPath);
            return Ok(new { message = "Folder created successfully", path = folderPath });
        }

        [HttpPost("upload")]
        public async Task<IActionResult> UploadFile([FromForm] IFormFile file, [FromForm] string folder, [FromForm] string storage)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest(new { message = "No file uploaded" });
            }

            // ✅ PREVENT uploading to "All" folder
            if (string.Equals(folder, "All", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Cannot upload to 'All' folder. Please select a specific folder." });
            }

            // ✅ FIXED: Upload directly to media/{folder} not media/{storage}/{folder}
            var folderPath = Path.Combine(_environment.WebRootPath, "media", folder);

            if (!Directory.Exists(folderPath))
            {
                Directory.CreateDirectory(folderPath);
            }

            var fileName = Path.GetFileNameWithoutExtension(file.FileName);
            var extension = Path.GetExtension(file.FileName);
            var uniqueFileName = $"{fileName}_{DateTime.Now.Ticks}{extension}";
            var filePath = Path.Combine(folderPath, uniqueFileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            // ✅ NEW: Get updated folder count after upload
            var fileCount = Directory.GetFiles(folderPath, "*.*", SearchOption.AllDirectories)
                .Where(f => IsImageFile(f))
                .Count();

            // ✅ NEW: Calculate total file count across all folders for "All" folder
            var mediaPath = Path.Combine(_environment.WebRootPath, "media");
            var totalFileCount = Directory.GetDirectories(mediaPath)
                .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
                .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
                .Where(f => IsImageFile(f))
                .Count();

            return Ok(new
            {
                message = "File uploaded successfully",
                url = $"/media/{folder}/{uniqueFileName}",
                fileName = uniqueFileName,
                folderName = folder,
                fileCount = fileCount,  // ✅ Specific folder count
                totalFileCount = totalFileCount  // ✅ Total count for "All" folder
            });
        }

        [HttpGet("files/all")]
        public IActionResult GetAllFiles()
        {
            try
            {
                var mediaPath = Path.Combine(_environment.WebRootPath, "media");

                if (!Directory.Exists(mediaPath))
                {
                    return Ok(new List<object>());
                }

                var allFiles = new List<object>();

                // ✅ Get all subdirectories (folders) but exclude "All"
                var folders = Directory.GetDirectories(mediaPath)
                    .Where(f => !string.Equals(Path.GetFileName(f), "All", StringComparison.OrdinalIgnoreCase)); // ✅ Exclude "All"

                foreach (var folder in folders)
                {
                    var folderName = Path.GetFileName(folder);
                    var files = Directory.GetFiles(folder)
                        .Where(f => IsImageFile(f))
                        .Select(f => new
                        {
                            name = Path.GetFileName(f),
                            url = $"/media/{folderName}/{Path.GetFileName(f)}",
                            size = new FileInfo(f).Length,
                            folder = folderName
                        });

                    allFiles.AddRange(files);
                }

                return Ok(allFiles);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Failed to load files" });
            }
        }

        [HttpGet("folders/refresh-counts")]
        public IActionResult RefreshFolderCounts()
        {
            var mediaPath = Path.Combine(_environment.WebRootPath, "media");

            if (!Directory.Exists(mediaPath))
            {
                Directory.CreateDirectory(mediaPath);
                return Ok(new List<object>());
            }

            // ✅ Exclude "All" folder from counts
            var folderCounts = Directory.GetDirectories(mediaPath)
                .Select(d => new DirectoryInfo(d))
                .Where(d => !string.Equals(d.Name, "All", StringComparison.OrdinalIgnoreCase)) // ✅ Exclude "All"
                .Select(d => new
                {
                    name = d.Name,
                    fileCount = Directory.GetFiles(d.FullName, "*.*", SearchOption.AllDirectories)
                        .Where(f => IsImageFile(f))
                        .Count()
                })
                .ToDictionary(x => x.name, x => x.fileCount);

            return Ok(folderCounts);
        }

        [HttpDelete("delete-file")]
        [IgnoreAntiforgeryToken]  // ✅ ADD THIS LINE
        public IActionResult DeleteFile([FromBody] DeleteFileRequest request)
        {
            try
            {
                // ✅ SIMPLIFIED: Just use FileName directly
                if (string.IsNullOrWhiteSpace(request.FileName) || string.IsNullOrWhiteSpace(request.Folder))
                {
                    return BadRequest(new { success = false, message = "File name and folder are required" });
                }

                // ✅ PREVENT deleting from "All" folder
                if (string.Equals(request.Folder, "All", StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { success = false, message = "Cannot delete from 'All' folder. Please select the specific folder." });
                }

                // ✅ Build file path
                var filePath = Path.Combine(_environment.WebRootPath, "media", request.Folder, request.FileName);

                Console.WriteLine($"Attempting to delete file: {filePath}");

                // ✅ Check if file exists
                if (!System.IO.File.Exists(filePath))
                {
                    return NotFound(new { success = false, message = $"File not found: {request.FileName}" });
                }

                // ✅ Delete the file
                System.IO.File.Delete(filePath);

                // ✅ Get updated file count for the folder
                var folderPath = Path.Combine(_environment.WebRootPath, "media", request.Folder);
                var fileCount = Directory.GetFiles(folderPath, "*.*", SearchOption.AllDirectories)
                    .Where(f => IsImageFile(f))
                    .Count();

                // ✅ Calculate total file count for "All" folder
                var mediaPath = Path.Combine(_environment.WebRootPath, "media");
                var totalFileCount = Directory.GetDirectories(mediaPath)
                    .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
                    .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
                    .Where(f => IsImageFile(f))
                    .Count();

                return Ok(new
                {
                    success = true,
                    message = "File deleted successfully",
                    fileName = request.FileName,
                    folderName = request.Folder,
                    folderCount = fileCount,
                    totalFileCount = totalFileCount
                });
            }
            catch (IOException ex)
            {
                Console.WriteLine($"IO Error: {ex.Message}");
                return StatusCode(500, new { success = false, message = $"Failed to delete file: {ex.Message}" });
            }
            catch (UnauthorizedAccessException ex)
            {
                Console.WriteLine($"Access Error: {ex.Message}");
                return StatusCode(403, new { success = false, message = $"Access denied: {ex.Message}" });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"General Error: {ex.Message}");
                return StatusCode(500, new { success = false, message = $"An error occurred: {ex.Message}" });
            }
        }

        [HttpDelete("delete-folder")]
        [IgnoreAntiforgeryToken]
        public IActionResult DeleteFolder([FromBody] CreateFolderRequest request)
        {
            try
            {
                // ✅ PREVENT deleting "All" folder
                if (string.Equals(request.Name, "All", StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { success = false, message = "Cannot delete 'All' folder. This folder is reserved." });
                }

                // ✅ Check if folder name is provided
                if (string.IsNullOrWhiteSpace(request.Name))
                {
                    return BadRequest(new { success = false, message = "Folder name is required" });
                }

                // ✅ Build folder path
                var folderPath = Path.Combine(_environment.WebRootPath, "media", request.Name);

                // ✅ Check if folder exists
                if (!Directory.Exists(folderPath))
                {
                    return NotFound(new { success = false, message = "Folder not found" });
                }

                // ✅ Delete folder and all its contents
                Directory.Delete(folderPath, recursive: true);

                // ✅ Calculate remaining total file count for "All" folder
                var mediaPath = Path.Combine(_environment.WebRootPath, "media");
                var totalFileCount = 0;

                if (Directory.Exists(mediaPath))
                {
                    totalFileCount = Directory.GetDirectories(mediaPath)
                        .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
                        .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
                        .Where(f => IsImageFile(f))
                        .Count();
                }

                return Ok(new
                {
                    success = true,
                    message = "Folder deleted successfully",
                    folderName = request.Name,
                    totalFileCount = totalFileCount
                });
            }
            catch (IOException ex)
            {
                return StatusCode(500, new { success = false, message = $"Failed to delete folder: {ex.Message}" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(403, new { success = false, message = $"Access denied: {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { success = false, message = $"An error occurred: {ex.Message}" });
            }
        }

        // Add this method after the DeleteFolder method (around line 290)
        [HttpPost("rename-file")]
        public IActionResult RenameFile([FromBody] RenameFileRequest request)
        {
            // ✅ Validate input
            if (string.IsNullOrWhiteSpace(request.NewName) || string.IsNullOrWhiteSpace(request.Folder))
            {
                return BadRequest(new { message = "New file name and folder are required" });
            }

            // ✅ PREVENT renaming in "All" folder
            if (string.Equals(request.Folder, "All", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Cannot rename files in 'All' folder. Please select the specific folder." });
            }

            try
            {
                // ✅ Extract original file name from URL - FIXED
                string originalFileName;

                if (request.FileUrl.StartsWith("http://") || request.FileUrl.StartsWith("https://"))
                {
                    // Absolute URL
                    var uri = new Uri(request.FileUrl);
                    originalFileName = Path.GetFileName(uri.LocalPath);
                }
                else
                {
                    // Relative URL - just get the filename
                    originalFileName = Path.GetFileName(request.FileUrl.TrimStart('/'));
                }

                // ✅ Build file paths
                var folderPath = Path.Combine(_environment.WebRootPath, "media", request.Folder);
                var oldFilePath = Path.Combine(folderPath, originalFileName);
                var newFilePath = Path.Combine(folderPath, request.NewName);

                // ✅ Check if old file exists
                if (!System.IO.File.Exists(oldFilePath))
                {
                    return NotFound(new { message = "File not found" });
                }

                // ✅ Check if new file name already exists
                if (System.IO.File.Exists(newFilePath))
                {
                    return BadRequest(new { message = "A file with this name already exists" });
                }

                // ✅ Rename the file
                System.IO.File.Move(oldFilePath, newFilePath);

                // ✅ Get updated file count
                var fileCount = Directory.GetFiles(folderPath, "*.*", SearchOption.AllDirectories)
                    .Where(f => IsImageFile(f))
                    .Count();

                // ✅ Calculate total file count for "All" folder
                var mediaPath = Path.Combine(_environment.WebRootPath, "media");
                var totalFileCount = Directory.GetDirectories(mediaPath)
                    .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
                    .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
                    .Where(f => IsImageFile(f))
                    .Count();

                return Ok(new
                {
                    message = "File renamed successfully",
                    oldFileName = originalFileName,
                    newFileName = request.NewName,
                    newUrl = $"/media/{request.Folder}/{request.NewName}",
                    folderName = request.Folder,
                    fileCount = fileCount,
                    totalFileCount = totalFileCount
                });
            }
            catch (IOException ex)
            {
                return StatusCode(500, new { message = $"Failed to rename file: {ex.Message}" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return StatusCode(403, new { message = $"Access denied: {ex.Message}" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"An error occurred: {ex.Message}" });
            }
        }

        // Add this method after the RenameFile method

        [HttpPost("move-file")]
        public IActionResult MoveFile([FromBody] MoveFileRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.FileName) ||
                string.IsNullOrWhiteSpace(request.SourceFolder) ||
                string.IsNullOrWhiteSpace(request.TargetFolder))
            {
                return BadRequest(new { message = "File name, source folder, and target folder are required" });
            }

            if (string.Equals(request.SourceFolder, "All", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(request.TargetFolder, "All", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Cannot move files from or to 'All' folder. Please select specific folders." });
            }

            if (string.Equals(request.SourceFolder, request.TargetFolder, StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Source and target folders cannot be the same" });
            }

            try
            {
                // ✅ FIXED: Extract filename from URL properly
                string fileName = string.IsNullOrEmpty(request.FileName)
                    ? Path.GetFileName(request.FileUrl.TrimStart('/'))
                    : request.FileName;

                var sourceFolderPath = Path.Combine(_environment.WebRootPath, "media", request.SourceFolder);
                var targetFolderPath = Path.Combine(_environment.WebRootPath, "media", request.TargetFolder);
                var sourceFilePath = Path.Combine(sourceFolderPath, fileName);
                var targetFilePath = Path.Combine(targetFolderPath, fileName);

                if (!System.IO.File.Exists(sourceFilePath))
                {
                    return NotFound(new { message = "Source file not found" });
                }

                if (!Directory.Exists(targetFolderPath))
                {
                    Directory.CreateDirectory(targetFolderPath);
                }

                if (System.IO.File.Exists(targetFilePath))
                {
                    var nameWithoutExtension = Path.GetFileNameWithoutExtension(fileName);
                    var extension = Path.GetExtension(fileName);
                    var uniqueFileName = $"{nameWithoutExtension}_{DateTime.Now.Ticks}{extension}";
                    targetFilePath = Path.Combine(targetFolderPath, uniqueFileName);
                    fileName = uniqueFileName;
                }

                System.IO.File.Move(sourceFilePath, targetFilePath);

                var sourceFolderCount = Directory.GetFiles(sourceFolderPath, "*.*", SearchOption.AllDirectories)
                    .Where(f => IsImageFile(f))
                    .Count();

                var targetFolderCount = Directory.GetFiles(targetFolderPath, "*.*", SearchOption.AllDirectories)
                    .Where(f => IsImageFile(f))
                    .Count();

                var mediaPath = Path.Combine(_environment.WebRootPath, "media");
                var totalFileCount = Directory.GetDirectories(mediaPath)
                    .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
                    .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
                    .Where(f => IsImageFile(f))
                    .Count();

                return Ok(new
                {
                    message = "File moved successfully",
                    fileName = fileName,
                    sourceFolder = request.SourceFolder,
                    targetFolder = request.TargetFolder,
                    newUrl = $"/media/{request.TargetFolder}/{fileName}",
                    sourceFolderCount = sourceFolderCount,
                    targetFolderCount = targetFolderCount,
                    totalFileCount = totalFileCount
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"An error occurred: {ex.Message}" });
            }
        }

        //[HttpDelete("delete-file")]
        //public IActionResult DeleteFile([FromBody] DeleteFileRequest request)
        //        {
        //            // ✅ Validate input
        //            if (string.IsNullOrWhiteSpace(request.FileName) || string.IsNullOrWhiteSpace(request.Folder))
        //            {
        //                return BadRequest(new { message = "File name and folder are required" });
        //            }

        //            // ✅ PREVENT deleting from "All" folder
        //            if (string.Equals(request.Folder, "All", StringComparison.OrdinalIgnoreCase))
        //            {
        //                return BadRequest(new { message = "Cannot delete from 'All' folder. Please select the specific folder." });
        //            }

        //            try
        //            {
        //                // ✅ Extract file name from URL if it's a URL path
        //                var fileName = request.FileName;
        //                if (fileName.StartsWith("/") || fileName.Contains("://"))
        //                {
        //                    var urlPath = new Uri(fileName, UriKind.RelativeOrAbsolute).AbsolutePath;
        //                    fileName = Path.GetFileName(urlPath);
        //                }

        //                // ✅ Build file path
        //                var filePath = Path.Combine(_environment.WebRootPath, "media", request.Folder, fileName);

        //                // ✅ Check if file exists
        //                if (!System.IO.File.Exists(filePath))
        //                {
        //                    return NotFound(new { message = "File not found" });
        //                }

        //                // ✅ Delete the file
        //                System.IO.File.Delete(filePath);

        //                // ✅ Get updated file count for the folder
        //                var folderPath = Path.Combine(_environment.WebRootPath, "media", request.Folder);
        //                var fileCount = Directory.GetFiles(folderPath, "*.*", SearchOption.AllDirectories)
        //                    .Where(f => IsImageFile(f))
        //                    .Count();

        //                // ✅ Calculate total file count for "All" folder
        //                var mediaPath = Path.Combine(_environment.WebRootPath, "media");
        //                var totalFileCount = Directory.GetDirectories(mediaPath)
        //                    .Where(d => !string.Equals(Path.GetFileName(d), "All", StringComparison.OrdinalIgnoreCase))
        //                    .SelectMany(d => Directory.GetFiles(d, "*.*", SearchOption.AllDirectories))
        //                    .Where(f => IsImageFile(f))
        //                    .Count();

        //                return Ok(new
        //                {
        //                    message = "File deleted successfully",
        //                    fileName = fileName,
        //                    folderName = request.Folder,
        //                    fileCount = fileCount,
        //                    totalFileCount = totalFileCount
        //                });
        //            }
        //            catch (IOException ex)
        //            {
        //                return StatusCode(500, new { message = $"Failed to delete file: {ex.Message}" });
        //            }
        //            catch (UnauthorizedAccessException ex)
        //            {
        //                return StatusCode(403, new { message = $"Access denied: {ex.Message}" });
        //            }
        //            catch (Exception ex)
        //            {
        //                return StatusCode(500, new { message = $"An error occurred: {ex.Message}" });
        //            }
        //        }

        // ✅ NEW: Helper method to get relative path
        private string GetRelativePath(string basePath, string fullPath)
        {
            var relativePath = Path.GetRelativePath(basePath, fullPath);
            return relativePath.Replace("\\", "/");
        }

        private bool IsImageFile(string filePath)
        {
            var extension = Path.GetExtension(filePath).ToLowerInvariant();
            return extension == ".jpg" || extension == ".jpeg" ||
                   extension == ".png" || extension == ".gif" ||
                   extension == ".bmp" || extension == ".webp";
        }

        private bool IsImageFile1(string filePath)
        {
            var extension = Path.GetExtension(filePath).ToLowerInvariant();
            return extension == ".jpg" || extension == ".jpeg" ||
                   extension == ".png" || extension == ".gif" ||
                   extension == ".webp" || extension == ".svg";
        }
    }

    public class FolderInfo
    {
        public string name { get; set; }
        public int fileCount { get; set; }
    }

    public class CreateFolderRequest
    {
        public string Name { get; set; }
        public string Storage { get; set; }
    }

    public class DeleteFileRequest
    {
        public string FileUrl { get; set; }      // ✅ Added
        public string FileName { get; set; }
        public string Folder { get; set; }
    }
    // Add these request models at the end of the file (after DeleteFileRequest)

    public class RenameFileRequest
    {
        public string FileUrl { get; set; }
        public string NewName { get; set; }
        public string Folder { get; set; }
        public string Storage { get; set; }
    }

    public class MoveFileRequest
    {
        public string FileUrl { get; set; }
        public string FileName { get; set; }
        public string SourceFolder { get; set; }
        public string TargetFolder { get; set; }
        public string Storage { get; set; }
    }
}
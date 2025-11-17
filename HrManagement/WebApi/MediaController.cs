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
}
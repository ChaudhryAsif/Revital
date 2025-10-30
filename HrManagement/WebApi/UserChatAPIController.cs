using Dapper;
using HrManagement.Data;
using HrManagement.Helpers;
using HrManagement.Models.Chat;
using HrManagement.Service;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using System.Data;

namespace HrManagement.WebApi
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class UserChatAPIController : ControllerBase
    {
        private readonly DataContext _context;
        private readonly IFileUploadService _IfileUploadService;
        private readonly IHubContext<ChatHub> _hubContext;
        private readonly IWebHostEnvironment _env;
        public UserChatAPIController(DataContext context, IFileUploadService IfileUploadService, IHubContext<ChatHub> hubContext, IWebHostEnvironment env)
        {
            _context = context;
            _IfileUploadService = IfileUploadService;
            _hubContext = hubContext;
            _env = env;
        }

        [HttpGet("chatlist")]

        public async Task<IActionResult> GetChatList()
        {
            try
            {
                var currentUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                using var connection = _context.CreateConnection();
                connection.Open();

                var parameters = new DynamicParameters();
                parameters.Add("@CurrentUserId", currentUserId, DbType.Int32);

                var chats = (await connection.QueryAsync<dynamic>(
                    "sp_GetChatList",
                       parameters,
                    commandType: CommandType.StoredProcedure
                )).ToList();

                var chatItems = chats.Select(c => new ChatItem
                {
                    Id = c.Id,
                    Type = c.Type,
                    Title = c.Title,
                    Last = FormatLastMessage(c.LastMessageType, c.LastMessage),
                    LastMessageType = c.LastMessageType,
                    LastAt = !string.IsNullOrEmpty(c.LastAt)
                             ? FormatChatTime(Convert.ToDateTime(c.LastAt))
                              : string.Empty,
                    Unread = c.UnreadCount,
                    Avatar = string.IsNullOrWhiteSpace(c.Avatar)
                        ? (c.Type == "group" ? "/images/Revital-Health-mini.png" : "/images/Revital-Health-mini.png")
                        : c.Avatar,

                    Presence = c.Type == "direct"
                            ? new Presence
                            {
                                Online = Convert.ToBoolean(c.Online),   // ⭐ convert int to bool
                                LastSeen = c.LastSeen != null
                                    ? FormatChatTime(Convert.ToDateTime(c.LastSeen).ToString("yyyy-MM-dd HH:mm"))
                                    : string.Empty
                            }
                            : null,

                    Blocked = Convert.ToBoolean(c.IsBlocked),       // ⭐ convert int to bool

                    GroupDescription = c.GroupDescription,
                    MembersJson = c.MembersJson,
                    VisibleTo = c.VisibleTo,
                    Departments = c.Departments,
                    Sites = c.Sites,
                    DepartmentsSubCategories = c.DepartmentsSubCategories,

                })
               .OrderByDescending(c =>
               {
                   if (string.IsNullOrEmpty(c.LastAt))
                       return DateTime.MinValue;

                   if (c.LastAt.Equals("Yesterday", StringComparison.OrdinalIgnoreCase))
                       return DateTime.Today.AddDays(-1);

                   if (DateTime.TryParse(c.LastAt, out var dt))
                       return dt;

                   return DateTime.MinValue; // fallback for unparseable strings
               }).ToList();


                return Ok(new { StatusCode = 200, data = chatItems });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);

                return StatusCode(500, new
                {
                    StatusCode = 500,
                    data = "",
                    message = "An error occurred while fetching the chat list."
                });
            }
        }
        [HttpGet("GetMessages")]
        public async Task<IActionResult> GetMessages(int? chatId, string? type)
        {

            try
            {
                var currentUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                using var connection = _context.CreateConnection();
                connection.Open();
                var parameters = new DynamicParameters();
                parameters.Add("@ChatId", chatId, DbType.Int32);
                parameters.Add("@Type", type, DbType.String);
                parameters.Add("@CurrentUserId", currentUserId, DbType.Int32);

                var messages = await connection.QueryAsync<ChatMessage>(
                    "GetChatMessages",
                    parameters,
                    commandType: CommandType.StoredProcedure
                );
                return Ok(new { StatusCode = 200, data = messages });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);

                return StatusCode(500, new
                {
                    StatusCode = 500,
                    data = "",
                    message = "An error occurred while fetching the chat list."
                });
            }
        }
        private string FormatLastMessage(string messageType, string messageText)
        {
            return messageType?.ToLower() switch
            {
                "image" => "📷 Photo",
                "video" => "🎥 Video",
                "audio" => "🎵 Audio",
                "doc" => "📄 Document",
                _ => messageText ?? string.Empty
            };
        }
        private string FormatChatTime(object lastAtObj)
        {
            if (lastAtObj == null)
                return "";

            DateTime lastAt;


            if (lastAtObj is string strValue)
            {
                if (strValue.Equals("Yesterday", StringComparison.OrdinalIgnoreCase))
                    return "Yesterday";

                if (!DateTime.TryParse(strValue, out lastAt))
                    return strValue;
            }
            else if (lastAtObj is DateTime dtValue)
            {
                lastAt = dtValue;
            }
            else
            {
                return lastAtObj.ToString();
            }

            var today = DateTime.Today;
            var yesterday = today.AddDays(-1);

            if (lastAt.Date == today)
                return lastAt.ToString("HH:mm tt");
            else if (lastAt.Date == yesterday)
                return "Yesterday";
            else
                return lastAt.ToString("dd/MM/yyyy");
        }
        [HttpPost("SendMessage")]
        public async Task<IActionResult> SendMessage([FromForm] CreateChatMessage model, IFormFile? MediaFile)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var firstName = HttpContext.Session.GetString("FirstName");
                var lastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{firstName} {lastName}";

                string mediaUrl = null;
                string mediaThumbnailUrl = null;
                string fileName = null;
                string fileSize = null;
                string originalFileName = null;
                if (MediaFile != null && MediaFile.Length > 0)
                {
                    var uploadPath = Path.Combine(_env.WebRootPath, "Uploads", "ChatMedia");
                    if (!Directory.Exists(uploadPath)) Directory.CreateDirectory(uploadPath);
                    fileName = $"{Guid.NewGuid()}_{Path.GetFileName(MediaFile.FileName)}";

                    originalFileName = Path.GetFileName(MediaFile.FileName);
                    var allowedTypes = new[]
                         {                                  
                                      // Images
                                      "image/jpeg", "image/png", "image/gif", "image/webp",
                                      // Videos
                                      "video/mp4", "video/webm", "video/ogg",
                                      // Audio
                                      "audio/mpeg", "audio/wav", "audio/ogg",
                                      // Documents
                                      "application/pdf",
                                      "application/msword", // .doc
                                      "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
                                      "application/vnd.ms-excel", // .xls
                                      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
                                      "application/vnd.ms-powerpoint", // .ppt
                                      "application/vnd.openxmlformats-officedocument.presentationml.presentation", // .pptx
                                      "text/plain" // .txt
                                        };
                    if (!allowedTypes.Contains(MediaFile.ContentType))
                    {
                        return BadRequest(new { StatusCode = 400, Message = "Unsupported file type." });
                    }

                    if (MediaFile.Length > 10 * 1024 * 1024) // 10 MB limit
                    {
                        return BadRequest(new { StatusCode = 400, Message = "File too large." });
                    }


                    var filePath = Path.Combine(uploadPath, fileName);
                    using (var stream = new FileStream(filePath, FileMode.Create))
                    {
                        await MediaFile.CopyToAsync(stream);
                    }

                    mediaUrl = Path.Combine("/Uploads/ChatMedia", fileName).Replace("\\", "/");

                    fileSize = (MediaFile.Length / 1024).ToString() + " KB";
                    if (model.MessageType.ToLower() == "image" || model.MessageType.ToLower() == "video")
                    {
                        mediaThumbnailUrl = mediaUrl;
                    }
                }

                using var connection = _context.CreateConnection();
                connection.Open();

                var newId = await connection.ExecuteScalarAsync<int>(
                    "sp_AddChatMessage",
                    new
                    {
                        SenderId = loggedInUserId,
                        ReceiverId = model.ReceiverId,
                        GroupId = model.GroupId,
                        MessageType = model.MessageType,
                        MessageText = model.MessageText,
                        MediaUrl = mediaUrl,
                        MediaThumbnailUrl = mediaThumbnailUrl,
                        FileName = originalFileName,
                        FileSize = fileSize,
                        ApprovedBy = model.ApprovedBy,
                        CreatedById = loggedInUserId,
                        CreatedBy = fullName,
                        ModifiedById = loggedInUserId,
                        ModifiedBy = fullName,
                        IsRead = 0,
                        IsActive = 1,
                        Status = "sent",
                        FromMe = 1
                    },
                    commandType: CommandType.StoredProcedure
                );

                var message = await connection.QueryFirstOrDefaultAsync<dynamic>(
           "SELECT TOP 1 * FROM ChatMessages WHERE MessageId = @MessageId",
           new { MessageId = newId }
       );
                if (model?.GroupId != null)
                {
                    message.GroupId = model?.GroupId;
                    message.IsGroup = true;
                    message.Name = fullName;
                    await _hubContext.Clients.Group(model?.GroupId.ToString()).SendAsync("ReceiveMessage", (object)message);
                }
                else
                {
                    var receiverConn = ChatHub.GetConnectionId(model.ReceiverId.ToString());
                    var senderConn = ChatHub.GetConnectionId(loggedInUserId.ToString());
                    if (_hubContext != null && !string.IsNullOrEmpty(receiverConn))
                    {
                        await _hubContext.Clients.Client(receiverConn).SendAsync("ReceiveMessage", (object)message);
                    }

                    if (!string.IsNullOrEmpty(senderConn))
                    {
                        await _hubContext?.Clients.Client(senderConn).SendAsync("ReceiveMessage", (object)message);
                    }
                }

                return Ok(new
                {
                    StatusCode = 200,
                    data = new { MessageId = newId }
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while sending the message"
                });
            }
        }

        [HttpPost("EditMessage")]
        public async Task<IActionResult> EditMessage([FromBody] EditMessageRequest model)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                if (loggedInUserId == null)
                    return Unauthorized("User not logged in.");

                if (model == null || model.MessageId <= 0 || string.IsNullOrWhiteSpace(model.MessageText))
                    return BadRequest("Invalid request data.");

                using var connection = _context.CreateConnection();
                var parameters = new DynamicParameters();
                parameters.Add("@MessageId", model.MessageId);
                parameters.Add("@NewText", model.MessageText);
                parameters.Add("@UserId", loggedInUserId);

                await connection.ExecuteAsync("sp_EditChatMessage", parameters, commandType: CommandType.StoredProcedure);

                // Notify via SignalR so all users get live update
                await _hubContext.Clients.All.SendAsync("MessageEdited", new
                {
                    MessageId = model.MessageId,
                    NewText = model.MessageText
                });

                return Ok(new { success = true, message = "Message updated successfully." });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

        [HttpPost("DeleteMessage")]
        public async Task<IActionResult> DeleteMessage([FromBody] DeleteMessageRequest model)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                if (loggedInUserId == null)
                    return Unauthorized("User not logged in.");

                if (model == null || model.MessageId <= 0)
                    return BadRequest("Invalid request data.");

                using var connection = _context.CreateConnection();
                var parameters = new DynamicParameters();
                parameters.Add("@MessageId", model.MessageId);
                parameters.Add("@UserId", loggedInUserId);

                // Check if user owns the message before deleting
                var messageExists = await connection.QueryFirstOrDefaultAsync<int>(
                    "SELECT COUNT(1) FROM ChatMessages WHERE MessageId = @MessageId AND SenderId = @UserId AND IsActive = 1",
                    new { MessageId = model.MessageId, UserId = loggedInUserId });

                if (messageExists == 0)
                    return BadRequest("Message not found or you don't have permission to delete it.");

                // Soft delete the message
                await connection.ExecuteAsync(
                    "UPDATE ChatMessages SET IsActive = 0, ModifiedById = @UserId, ModifiedDate = GETDATE() WHERE MessageId = @MessageId",
                    new { MessageId = model.MessageId, UserId = loggedInUserId });

                // Notify via SignalR so all users get live update
                await _hubContext.Clients.All.SendAsync("MessageDeleted", new
                {
                    MessageId = model.MessageId
                });

                return Ok(new { success = true, message = "Message deleted successfully." });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new { success = false, message = "An error occurred while deleting the message." });
            }
        }
        
        [HttpGet("GetChatAuditLogs")]
        public async Task<IActionResult> GetChatAuditLogs(
            int? userA,
            int? userB,
            DateTime? startDate,
            DateTime? endDate,
            string? messageType,
            string? searchText)
        {
            try
            {
                // ✅ Verify Super Admin access
                var userRoles = HttpContext.Session.GetString("UserRoleName");
                if (string.IsNullOrEmpty(userRoles) || !userRoles.ToLower().Contains("super admin"))
                {
                    return Unauthorized(new { StatusCode = 401, Message = "Unauthorized access" });
                }

                using var connection = _context.CreateConnection();
                connection.Open();

                var parameters = new DynamicParameters();
                parameters.Add("@UserA", userA, DbType.Int32);
                parameters.Add("@UserB", userB, DbType.Int32);
                parameters.Add("@StartDate", startDate, DbType.DateTime);
                parameters.Add("@EndDate", endDate, DbType.DateTime);
                parameters.Add("@MessageType", messageType, DbType.String);
                parameters.Add("@SearchText", searchText, DbType.String);

                var logs = await connection.QueryAsync<dynamic>(
                    "sp_GetChatAuditLogs",
                    parameters,
                    commandType: CommandType.StoredProcedure
                );

                return Ok(new { StatusCode = 200, data = logs });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new { StatusCode = 500, Message = "Error fetching audit logs" });
            }
        }

        [HttpGet("GetAllUsers")]
        public async Task<IActionResult> GetAllUsers()
        {
            try
            {
                // ✅ Super Admin check
                var userRoles = HttpContext.Session.GetString("UserRoleName");
                if (string.IsNullOrEmpty(userRoles) || !userRoles.ToLower().Contains("super admin"))
                {
                    return Unauthorized(new { StatusCode = 401, Message = "Unauthorized" });
                }

                using var connection = _context.CreateConnection();
                var users = await connection.QueryAsync<dynamic>(
                    "SELECT UserId AS Id, CONCAT(FirstName, ' ', LastName) AS Name FROM Users WHERE IsActive = 1 ORDER BY FirstName"
                );

                return Ok(new { StatusCode = 200, data = users });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new { StatusCode = 500, Message = "Error fetching users" });
            }
        }

        [HttpGet("GetChatStatistics")]
        public async Task<IActionResult> GetChatStatistics()
        {
            try
            {
                var userRoles = HttpContext.Session.GetString("UserRoleName");
                var currentUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));

                if (string.IsNullOrEmpty(userRoles) || !userRoles.ToLower().Contains("super admin"))
                {
                    return Unauthorized();
                }

                using var connection = _context.CreateConnection();

                // Use the stored procedure to get chat list with unread counts
                var parameters = new DynamicParameters();
                parameters.Add("@CurrentUserId", currentUserId, DbType.Int32);

                var chats = await connection.QueryAsync<dynamic>(
                    "sp_GetChatList",
                    parameters,
                    commandType: CommandType.StoredProcedure
                );

                // Calculate statistics from the chat list
                var totalChats = chats.Count();
                var totalUnread = chats.Sum(c => (int)c.UnreadCount);

                // Get other statistics directly from database
                var otherStats = await connection.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT 
                (SELECT COUNT(*) FROM ChatMessages WHERE IsActive = 1) AS TotalMessages,
                (SELECT COUNT(*) FROM ChatMessages 
                 WHERE MessageType IN ('image', 'video', 'audio') AND IsActive = 1) AS TotalMedia,
                (SELECT COUNT(*) FROM ChatMessages 
                 WHERE MessageType = 'doc' AND IsActive = 1) AS TotalDocs
        ");

                var stats = new
                {
                    TotalChats = totalChats,
                    TotalMessages = (int)otherStats.TotalMessages,
                    TotalMedia = (int)otherStats.TotalMedia,
                    TotalDocs = (int)otherStats.TotalDocs,
                    TotalUnread = totalUnread
                };

                return Ok(new { StatusCode = 200, data = stats });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new { StatusCode = 500, Message = "Error" });
            }
        }

        //[HttpGet("GetChatStatistics")]
        //public async Task<IActionResult> GetChatStatistics()
        //{
        //    try
        //    {
        //        var userRoles = HttpContext.Session.GetString("UserRoleName");
        //        if (string.IsNullOrEmpty(userRoles) || !userRoles.ToLower().Contains("super admin"))
        //        {
        //            return Unauthorized();
        //        }

        //        using var connection = _context.CreateConnection();

        //        var stats = await connection.QueryFirstOrDefaultAsync<dynamic>(@"
        //    SELECT 
        //        (SELECT COUNT(DISTINCT 
        //            CASE 
        //                WHEN SenderId < ReceiverId 
        //                THEN CAST(SenderId AS VARCHAR) + '-' + CAST(ReceiverId AS VARCHAR)
        //                ELSE CAST(ReceiverId AS VARCHAR) + '-' + CAST(SenderId AS VARCHAR)
        //            END
        //         ) FROM ChatMessages WHERE IsActive = 1 AND ReceiverId IS NOT NULL) AS TotalChats,
        //        (SELECT COUNT(*) FROM ChatMessages WHERE IsActive = 1) AS TotalMessages,
        //        (SELECT COUNT(*) FROM ChatMessages 
        //         WHERE MessageType IN ('image', 'video', 'audio') AND IsActive = 1) AS TotalMedia,
        //        (SELECT COUNT(*) FROM ChatMessages 
        //         WHERE MessageType = 'doc' AND IsActive = 1) AS TotalDocs
        //");

        //        return Ok(new { StatusCode = 200, data = stats });
        //    }
        //    catch (Exception ex)
        //    {
        //        ExceptionLogger.LogException(ex);
        //        return StatusCode(500, new { StatusCode = 500, Message = "Error" });
        //    }
        //}

        [HttpPost("ReplaceMedia")]
        public async Task<IActionResult> ReplaceMedia([FromForm] int MessageId, IFormFile? MediaFile, string? MessageType)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var firstName = HttpContext.Session.GetString("FirstName");
                var lastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{firstName} {lastName}";

                if (MediaFile == null || MediaFile.Length == 0)
                {
                    return BadRequest(new { StatusCode = 400, Message = "No file provided." });
                }

                using var connection = _context.CreateConnection();
                connection.Open();

                // Verify the message belongs to the current user
                var message = await connection.QueryFirstOrDefaultAsync<dynamic>(
                    "SELECT * FROM ChatMessages WHERE MessageId = @MessageId AND SenderId = @UserId AND IsActive = 1",
                    new { MessageId, UserId = loggedInUserId }
                );

                if (message == null)
                {
                    return BadRequest(new { StatusCode = 400, Message = "Message not found or you don't have permission." });
                }

                // Delete old file if it exists
                if (!string.IsNullOrEmpty(message.MediaUrl))
                {
                    var oldFilePath = Path.Combine(_env.WebRootPath, message.MediaUrl.TrimStart('/').Replace("/", "\\"));
                    if (System.IO.File.Exists(oldFilePath))
                    {
                        try
                        {
                            System.IO.File.Delete(oldFilePath);
                        }
                        catch (Exception ex)
                        {
                            ExceptionLogger.LogException(ex);
                        }
                    }
                }

                // Upload new file
                var uploadPath = Path.Combine(_env.WebRootPath, "Uploads", "ChatMedia");
                if (!Directory.Exists(uploadPath))
                {
                    Directory.CreateDirectory(uploadPath);
                }

                var fileName = $"{Guid.NewGuid()}_{Path.GetFileName(MediaFile.FileName)}";
                var originalFileName = Path.GetFileName(MediaFile.FileName);

                // ✅ Validate file type
                var allowedTypes = new[]
                {
            "image/jpeg", "image/png", "image/gif", "image/webp",
            "video/mp4", "video/webm", "video/ogg",
            "audio/mpeg", "audio/wav", "audio/ogg",
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "text/plain"
        };

                if (!allowedTypes.Contains(MediaFile.ContentType))
                {
                    return BadRequest(new { StatusCode = 400, Message = "Unsupported file type." });
                }

                if (MediaFile.Length > 10 * 1024 * 1024)
                {
                    return BadRequest(new { StatusCode = 400, Message = "File too large. Maximum size is 10 MB." });
                }

                // Save the new file
                var filePath = Path.Combine(uploadPath, fileName);
                using (var stream = new FileStream(filePath, FileMode.Create))
                {
                    await MediaFile.CopyToAsync(stream);
                }

                var mediaUrl = Path.Combine("/Uploads/ChatMedia", fileName).Replace("\\", "/");
                var fileSize = (MediaFile.Length / 1024).ToString() + " KB";

                // ✅ Determine actual message type based on file content type
                string actualMessageType = "doc"; // default
                if (MediaFile.ContentType.StartsWith("image/"))
                {
                    actualMessageType = "image";
                }
                else if (MediaFile.ContentType.StartsWith("video/"))
                {
                    actualMessageType = "video";
                }
                else if (MediaFile.ContentType.StartsWith("audio/"))
                {
                    actualMessageType = "audio";
                }

                // ✅ Determine media thumbnail
                string mediaThumbnailUrl = null;
                if (actualMessageType == "image" || actualMessageType == "video")
                {
                    mediaThumbnailUrl = mediaUrl;
                }

                // ✅ Update database - INCLUDING MessageType field
                await connection.ExecuteAsync(@"
            UPDATE ChatMessages 
            SET MediaUrl = @MediaUrl, 
                MediaThumbnailUrl = @MediaThumbnailUrl,
                FileName = @FileName,
                FileSize = @FileSize,
                MessageType = @MessageType,
                ModifiedById = @UserId,
                ModifiedBy = @ModifiedBy,
                ModifiedDate = GETDATE()
            WHERE MessageId = @MessageId",
                    new
                    {
                        MediaUrl = mediaUrl,
                        MediaThumbnailUrl = mediaThumbnailUrl,
                        FileName = originalFileName,
                        FileSize = fileSize,
                        MessageType = actualMessageType, // ✅ Update the type!
                        MessageId,
                        UserId = loggedInUserId,
                        ModifiedBy = fullName
                    }
                );

                // Notify via SignalR with correct type
                await _hubContext.Clients.All.SendAsync("MediaReplaced", new
                {
                    MessageId,
                    MediaUrl = mediaUrl,
                    FileName = originalFileName,
                    FileSize = fileSize,
                    MessageType = actualMessageType // ✅ Send correct type
                });

                return Ok(new
                {
                    StatusCode = 200,
                    Message = "Media replaced successfully",
                    Data = new
                    {
                        MediaUrl = mediaUrl,
                        MessageType = actualMessageType
                    }
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new { StatusCode = 500, Message = "An error occurred while replacing media." });
            }
        }
    }
}
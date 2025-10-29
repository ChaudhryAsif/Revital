using Dapper;
using DocumentFormat.OpenXml.Spreadsheet;
using HrManagement.ApplicationSetting;
using HrManagement.Data;
using HrManagement.Helpers;
using HrManagement.Models;
using HrManagement.Service;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using System.Data;

namespace HrManagement.WebApi
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class GroupsAPIController : ControllerBase
    {
        private readonly DataContext _context;
        private readonly IFileUploadService _IfileUploadService;
        public GroupsAPIController(DataContext context, IFileUploadService IfileUploadService)
        {
            _context = context;
            _IfileUploadService = IfileUploadService;
        }

        [HttpGet("GetAll")]
        public async Task<IActionResult> GetAll(
                                               [FromQuery] string? search,
                                               [FromQuery] string sortColumn = "CreatedDate",
                                               [FromQuery] string sortDirection = "DESC",
                                               [FromQuery] int pageNumber = 0,
                                               [FromQuery] int pageSize = 10)
        {
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var result = await connection.QueryAsync<Models.Groups>(
                    "sp_GetAllGroups",
                    new
                    {
                        Search = search,
                        SortColumn = sortColumn,
                        SortDirection = sortDirection,
                        PageNumber = pageNumber,
                        PageSize = pageSize
                    },
                    commandType: CommandType.StoredProcedure
                );
                return Ok(new
                {
                    StatusCode = 200,
                    data = result
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    data = ""
                });
            }
        }


        [HttpPost("GetById")]
        public async Task<IActionResult> GetById(int? id)
        {
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var group = await connection.QueryFirstOrDefaultAsync<Models.Groups>(
                    "sp_GetGroupById",
                    new { GroupId = id },
                    commandType: CommandType.StoredProcedure
                );

                if (group == null)
                {
                    return NotFound(new
                    {
                        StatusCode = 404,
                        Message = $"Group with ID {id} not found"
                    });
                }
                return Ok(new
                {
                    StatusCode = 200,
                    data = group
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while fetching the group"
                });
            }
        }


        [HttpPost("Add")]
        public async Task<IActionResult> Add([FromForm] GroupsCreate model, IFormFile? Images = null)
        {
            try
            {
                var file = new FileMediaUpload();
                if (Images is not null || Images?.Length > 0)
                {
                    var allowedExtensions = new[] { ".jpg", ".jpeg", ".png" };

                    file = await _IfileUploadService.UploadAsync(Images, "GroupImage", allowedExtensions);
                }
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var firstName = HttpContext.Session.GetString("FirstName");
                var lastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{firstName} {lastName}";
                model.CreatedBy = fullName;
                model.CreatedById = loggedInUserId;
                model.ModifiedById = loggedInUserId;
                model.ModifiedBy = fullName;
                using var connection = _context.CreateConnection();
                connection.Open();
                var newId = await connection.ExecuteScalarAsync<int>(
                "sp_AddGroup",
                model,
                commandType: CommandType.StoredProcedure
            );

                if (Images is not null || Images?.Length > 0)
                {
                    file.Id = model?.FileId ?? 0;
                    file.CreatedDate = DateTime.UtcNow;
                    file.CreatedBy = fullName;
                    file.CreatedById = loggedInUserId;
                    file.ModifiedDate = DateTime.UtcNow;
                    file.ModifiedById = loggedInUserId;
                    file.ModifiedBy = fullName;
                    file.IsActive = true;
                    file.ModuleName = ApplicationSettings.ModuleName.Group;
                    file.ReferenceId = newId;
                    file.Status = ApplicationSettings.FileMediaStatus.Active;
                    file.Type = "GroupImage";
                    file.Description = null;
                    file.Title = null;
                    var isEffected = await _IfileUploadService.UpsertFileMediaAsync(file);

                }
                return Ok(new
                {
                    StatusCode = 200,
                    data = new { GroupId = newId }
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while adding the group"
                });
            }
        }


        [HttpGet("Delete")]
        public async Task<IActionResult> Delete([FromQuery] int id, [FromQuery] bool hard = false)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var firstName = HttpContext.Session.GetString("FirstName");
                var lastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{firstName} {lastName}";
                using var connection = _context.CreateConnection();
                connection.Open();
                var proc = hard ? "sp_DeleteGroupHard" : "sp_DeleteGroup";

                var parameters = new DynamicParameters();
                parameters.Add("GroupId", id);
                parameters.Add("ModifiedById", loggedInUserId);
                parameters.Add("ModifiedBy", fullName);
                parameters.Add("ResultCode", dbType: DbType.String, size: 2, direction: ParameterDirection.Output);

                await connection.ExecuteAsync(proc, parameters, commandType: CommandType.StoredProcedure);

                string resultCode = parameters.Get<string>("ResultCode");


                if (resultCode == "99")
                {
                    return NotFound(new
                    {
                        StatusCode = 404,
                        Message = $"Group with ID {id} not found"
                    });
                }

                return Ok(new
                {
                    StatusCode = 200,
                    Message = hard
                        ? "Group deleted permanently delete)"
                        : "Group deleted successfully delete)"
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while deleting the group"
                });
            }
        }

    }
}
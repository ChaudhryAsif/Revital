using Dapper;
using DocumentFormat.OpenXml.Wordprocessing;
using HrManagement.Data;
using HrManagement.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using System.Reflection;

namespace HrManagement.WebApi

{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class ModuleNotificationAPIController : ControllerBase
    {
        private readonly DataContext _context;
        private readonly IWebHostEnvironment _webHostEnvironment;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _env;
        public ModuleNotificationAPIController(DataContext context, IWebHostEnvironment webHostEnvironment, IConfiguration configuration, IWebHostEnvironment env)
        {
            _context = context;
            _webHostEnvironment = webHostEnvironment;
            _configuration = configuration;
            _env = env;
        }

        [HttpPost("Employees")]
        public async Task<ActionResult<IEnumerable<EmployeeDto>>> GetEmployees()
        {
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var sql = @"SELECT
                                  Id,
                                  FirstName,
                                  LastName,
                                  (FirstName + ' ' + LastName) AS EmployeeName,
                                  Email
                                  FROM Employee
                                  WHERE Status = 1 OR Status=2
                                  ORDER BY Id;
                                  ";
                var employees = await connection.QueryAsync<EmployeeDto>(sql);
                return Ok(new { StatusCode = 200, Data = employees });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { StatusCode = 500, Message = ex.Message });
            }
        }
        [HttpPost("Modules")]
        public async Task<ActionResult<IEnumerable<ModuleDto>>> GetModules()
        {
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var sql = "SELECT Id, ModuleTitle FROM ModuleNotifications WHERE IsActive = 1 ORDER BY ModuleTitle";
                var modules = await connection.QueryAsync<ModuleDto>(sql);
                return Ok(new { StatusCode = 200, Data = modules });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { StatusCode = 500, Message = ex.Message });
            }

        }
        [HttpGet("GetPermissions")]
        public async Task<ActionResult<IEnumerable<UserModuleNotification>>> GetPermissions(int moduleId)
        {
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var sql = @"SELECT Id, EmployeeId, ModuleId, IsEmail, IsInApp
                    FROM UserModuleNotifications
                    WHERE IsActive = 1 AND ModuleId = @ModuleId";
                var permissions = await connection.QueryAsync<UserModuleNotification>(sql, new { ModuleId = moduleId });
                return Ok(new { StatusCode = 200, Data = permissions });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { StatusCode = 500, Message = ex.Message });
            }
        }

        [HttpPost("Permissions")]
        public async Task<IActionResult> BulkUpsertPermissions(List<UserModuleNotification> models)
        {
            var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
            var createdByName = $"{HttpContext.Session.GetString("FirstName")} {HttpContext.Session.GetString("LastName")}";

            if (models == null || models.Count == 0)
                return BadRequest("No permissions provided.");

            const string sql = @"
    IF EXISTS (SELECT 1 FROM UserModuleNotifications WHERE EmployeeId = @EmployeeId AND ModuleId = @ModuleId)
    BEGIN
        UPDATE UserModuleNotifications
        SET IsEmail = @IsEmail,
            IsInApp = 0,
            ModifiedById = @ModifiedById,
            ModifiedBy = @ModifiedBy,
            ModifiedDate = GETDATE(),
            IsActive = 1,
            IsActiveApproved = 0
        WHERE ModuleId = @ModuleId AND EmployeeId = @EmployeeId;
    END
    ELSE
    BEGIN
        INSERT INTO UserModuleNotifications
            (EmployeeId, ModuleId, IsEmail, IsInApp, CreatedById, CreatedBy, CreatedDate, IsActive, IsActiveApproved)
        VALUES
            (@EmployeeId, @ModuleId, @IsEmail, 0, @CreatedById, @CreatedBy, GETDATE(), 1, 0);
    END";


            using var connection = _context.CreateConnection();
            connection.Open();
            using var tran = connection.BeginTransaction();

            try
            {
                foreach (var model in models)
                {
                    model.ModifiedById = loggedinUserId;
                    model.ModifiedBy = createdByName;
                    model.IsActive = true;
                    model.IsActiveApproved = false;

                    if (model.Id == 0)
                    {
                        model.CreatedById = loggedinUserId;
                        model.CreatedBy = createdByName;
                    }

                    await connection.ExecuteAsync(sql, model, tran);
                }
                var employeeIds = models.Select(m => m.EmployeeId).ToList();
                var resetSql = @"
                            UPDATE UserModuleNotifications
                            SET IsEmail = 0,
                                IsInApp = 0,
                                ModifiedById = @ModifiedById,
                                ModifiedBy = @ModifiedBy,
                                ModifiedDate = GETDATE(),
                                IsActive = 0
                            WHERE ModuleId = @ModuleId
                              AND EmployeeId NOT IN @EmployeeIds;
                            ";

                await connection.ExecuteAsync(resetSql, new
                {
                    ModuleId = models.First().ModuleId,
                    EmployeeIds = employeeIds,
                    ModifiedById = loggedinUserId,
                    ModifiedBy = createdByName
                }, tran);

                tran.Commit();
                return Ok(new { StatusCode = 200, Message = "Notification settings saved successfully" });
            }
            catch (Exception ex)
            {
                tran.Rollback();
                return StatusCode(500, new { StatusCode = 500, Message = ex.Message });
            }
        }
    }
}
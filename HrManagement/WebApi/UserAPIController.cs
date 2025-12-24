using Dapper;
using HrManagement.Data;
using HrManagement.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Data;

namespace HrManagement.WebApi
{
    //[Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class UserAPIController : ControllerBase
    {
        private readonly DataContext _context;

        public UserAPIController(DataContext context)  // ✅ FIXED: Added space
        {
            _context = context;
        }

        // GET: api/UserAPI/GetUsers
        [HttpGet("GetUsers")]
        public async Task<IActionResult> GetUsers()
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    // ✅ UPDATED: Use ISNULL to handle missing columns gracefully
                    var query = @"
                        SELECT 
                            UserId,
                            ISNULL(UserName, '') as UserName,
                            ISNULL(Email, '') as Email,
                            ISNULL(FirstName, '') as FirstName,
                            ISNULL(LastName, '') as LastName,
                            ISNULL(PhoneNumber, '') as Phone
                        FROM dbo.Users
                        WHERE ISNULL(IsActive, 1) = 1
                        ORDER BY FirstName";

                    var users = await connection.QueryAsync<dynamic>(query);

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Users fetched successfully",
                        Users = users
                    });
                }
            }
            catch (Exception ex)
            {
                // ✅ IMPROVED: Return detailed error for debugging
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error fetching users",
                    Error = ex.Message,
                    Details = ex.InnerException?.Message
                });
            }
        }

        // GET: api/UserAPI/GetUserById/{id}
        [HttpGet("GetUserById/{id}")]
        public async Task<IActionResult> GetUserById(int id)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    var query = @"
                        SELECT 
                            UserId,
                            ISNULL(UserName, '') as UserName,
                            ISNULL(Email, '') as Email,
                            ISNULL(FirstName, '') as FirstName,
                            ISNULL(LastName, '') as LastName,
                            ISNULL(PhoneNumber, '') as Phone
                        FROM dbo.Users
                        WHERE UserId = @UserId AND ISNULL(IsActive, 1) = 1";

                    var user = await connection.QueryFirstOrDefaultAsync<dynamic>(query, new { UserId = id });

                    if (user == null)
                    {
                        return NotFound(new
                        {
                            StatusCode = 404,
                            Message = "User not found"
                        });
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "User fetched successfully",
                        User = user
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error fetching user",
                    Error = ex.Message
                });
            }
        }

        // GET: api/UserAPI/GetUserFields
        [HttpGet("GetUserFields")]
        public IActionResult GetUserFields()
        {
            try
            {
                var fields = new[]
                {
                    new { Value = "user.firstName", Label = "First Name", Category = "User Fields" },
                    new { Value = "user.lastName", Label = "Last Name", Category = "User Fields" },
                    new { Value = "user.email", Label = "Email", Category = "User Fields" },
                    new { Value = "user.userName", Label = "Username", Category = "User Fields" },
                    new { Value = "user.phone", Label = "Phone", Category = "User Fields" }
                };

                return Ok(new
                {
                    StatusCode = 200,
                    Message = "User fields fetched successfully",
                    Fields = fields
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error fetching user fields",
                    Error = ex.Message
                });
            }
        }

        // GET: api/UserAPI/GetUsersByDepartment/{department}
        [HttpGet("GetUsersByDepartment/{department}")]
        public async Task<IActionResult> GetUsersByDepartment(string department)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    var query = @"
                        SELECT 
                            UserId,
                            ISNULL(UserName, '') as UserName,
                            ISNULL(Email, '') as Email,
                            ISNULL(FirstName, '') as FirstName,
                            ISNULL(LastName, '') as LastName,
                            ISNULL(PhoneNumber, '') as Phone
                        FROM dbo.Users
                        WHERE Department = @Department AND ISNULL(IsActive, 1) = 1
                        ORDER BY FirstName";

                    var users = await connection.QueryAsync<dynamic>(query, new { Department = department });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Users fetched successfully",
                        Users = users
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error fetching users",
                    Error = ex.Message
                });
            }
        }

        // GET: api/UserAPI/SearchUsers?searchTerm={term}
        [HttpGet("SearchUsers")]
        public async Task<IActionResult> SearchUsers([FromQuery] string searchTerm)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    var query = @"
                        SELECT 
                            UserId,
                            ISNULL(UserName, '') as UserName,
                            ISNULL(Email, '') as Email,
                            ISNULL(FirstName, '') as FirstName,
                            ISNULL(LastName, '') as LastName,
                            ISNULL(PhoneNumber, '') as Phone
                        FROM dbo.Users
                        WHERE 
                            ISNULL(IsActive, 1) = 1 AND
                            (
                                FirstName LIKE @SearchTerm OR
                                LastName LIKE @SearchTerm OR
                                Email LIKE @SearchTerm OR
                                UserName LIKE @SearchTerm
                            )
                        ORDER BY FirstName";

                    var searchPattern = $"%{searchTerm}%";
                    var users = await connection.QueryAsync<dynamic>(query, new { SearchTerm = searchPattern });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Users fetched successfully",
                        Users = users
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error searching users",
                    Error = ex.Message
                });
            }
        }
    }
}
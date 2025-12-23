using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using HrManagement.Data;
using Dapper;
using System.Data;

namespace HrManagement.WebApi
{
    //[Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class UserAPIController : ControllerBase
    {
        private readonly DataContext _context;

        public UserAPIController(DataContext context)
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
                    // SQL query to fetch users
                    var query = @"
                        SELECT 
                            UserId,
                            UserName,
                            Email,
                            FullName,
                            FirstName,
                            LastName,
                            Phone,
                            Department
                        FROM dbo.Users
                        WHERE IsActive = 1
                        ORDER BY FullName";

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
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error fetching users",
                    Error = ex.Message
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
                            UserName,
                            Email,
                            FullName,
                            FirstName,
                            LastName,
                            Phone,
                            Department
                        FROM dbo.Users
                        WHERE UserId = @UserId AND IsActive = 1";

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
                    new { Value = "user.fullName", Label = "Full Name", Category = "User Fields" },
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
                            UserName,
                            Email,
                            FullName,
                            FirstName,
                            LastName,
                            Phone,
                            Department
                        FROM dbo.Users
                        WHERE Department = @Department AND IsActive = 1
                        ORDER BY FullName";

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
                            UserName,
                            Email,
                            FullName,
                            FirstName,
                            LastName,
                            Phone,
                            Department
                        FROM dbo.Users
                        WHERE 
                            IsActive = 1 AND
                            (
                                FullName LIKE @SearchTerm OR
                                FirstName LIKE @SearchTerm OR
                                LastName LIKE @SearchTerm OR
                                Email LIKE @SearchTerm OR
                                UserName LIKE @SearchTerm
                            )
                        ORDER BY FullName";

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
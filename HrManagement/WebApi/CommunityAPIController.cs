using Dapper;
using HrManagement.Data;
using HrManagement.Helpers;
using HrManagement.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using System.Data;


namespace HrManagement.WebApi
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class CommunityAPIController : ControllerBase
    {
        private readonly DataContext _context;
        private readonly IWebHostEnvironment _webHostEnvironment;
        private readonly IConfiguration _configuration;
        private readonly Common _common;
        private readonly Email _email;
        public CommunityAPIController(DataContext context, IWebHostEnvironment webHostEnvironment, Common common, Email email, IConfiguration configuration)
        {
            _context = context;
            _webHostEnvironment = webHostEnvironment;
            _common = common;
            _email = email;
            _configuration = configuration;
        }
        [HttpPost("GetEmployeesList")]
        public async Task<IActionResult> GetEmployeesList(EmployeeFilter filters)
        {
            try
            {
                var tuple = await FilterEmployeesListData(filters);
                DataTableResponce dtr = new DataTableResponce();
                dtr.iTotalRecords = tuple.Item2;
                dtr.iTotalDisplayRecords = tuple.Item2;
                dtr.aaData = tuple.Item1;
                return Ok(dtr);

            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                throw ex;
            }
        }

        private async Task<Tuple<List<Employee>, int, int, int, int, int>> FilterEmployeesListData(EmployeeFilter search)
        {
            //var timezoneoffset = Convert.ToInt32(HttpContext.Current.Request.Cookies["timeZoneOffsetCookie"].Value);
            try
            {
                var sqlParams = new List<SqlParameter>();
                var sqlParams1 = new List<SqlParameter>();

                var whereClause = $" Where (E.Status = 1 OR E.Status = 2)";
                var SitesWhereClause = "";
                if (search.FormerEmployee == 1)
                {
                    whereClause = $" Where (E.Status = 1 OR E.Status = 2 OR E.Status = 3)";
                }

                if (!string.IsNullOrEmpty(search.FirstName))
                {
                    whereClause += "\n AND E.FirstName like '%'+@FirstName+'%'";
                    sqlParams.Add(new SqlParameter("@FirstName", search.FirstName));
                    sqlParams1.Add(new SqlParameter("@FirstName", search.FirstName));
                }
                if (!string.IsNullOrEmpty(search.LastName))
                {
                    whereClause += "\n AND E.LastName like '%'+@LastName+'%'";
                    sqlParams.Add(new SqlParameter("@LastName", search.LastName));
                    sqlParams1.Add(new SqlParameter("@LastName", search.LastName));
                }
                if (search.DepartmentId != null)
                {
                    whereClause += "\n AND E.DepartmentId = @DepartmentId";
                    sqlParams.Add(new SqlParameter("@DepartmentId", search.DepartmentId));
                    sqlParams1.Add(new SqlParameter("@DepartmentId", search.DepartmentId));

                }
                if (search.SiteId != null && search.SiteId.Count > 0)
                {
                    SitesWhereClause += "\n AND j.id in (" + string.Join(",", search.SiteId) + ") ";
                    //sqlParams.Add(new SqlParameter("@SiteId", search.SiteId));
                    //sqlParams1.Add(new SqlParameter("@SiteId", search.SiteId));

                }
                if (search.PositionId != null)
                {
                    whereClause += "\n AND E.PositionId = @PositionId";
                    sqlParams.Add(new SqlParameter("@PositionId", search.PositionId));
                    sqlParams1.Add(new SqlParameter("@PositionId", search.PositionId));
                }
                if (search.EmploymentStatusId != null)
                {
                    whereClause += "\n AND E.EmploymentStatusId = @EmploymentStatusId";
                    sqlParams.Add(new SqlParameter("@EmploymentStatusId", search.EmploymentStatusId));
                    sqlParams1.Add(new SqlParameter("@EmploymentStatusId", search.EmploymentStatusId));
                }


                var orderByClause = " ";

                if (string.IsNullOrEmpty(search.SortCol))
                {
                    orderByClause = "\n ORDER BY E.ModifiedDate DESC";

                }
                else
                {
                    if (search.sSortDir_0.Equals("asc"))
                    {
                        if (search.SortCol.Equals("SiteName"))
                        {
                            orderByClause = "\n ORDER BY E.SiteName asc";
                        }
                        else if (search.SortCol.Equals("TimeZone"))
                        {
                            orderByClause = "\n ORDER BY E.TimeZone asc";

                        }
                        else if (search.SortCol.Equals("CountryName"))
                        {
                            orderByClause = "\n ORDER BY E.CountryName asc";
                        }
                    }
                    if (search.sSortDir_0.Equals("desc"))
                    {

                        if (search.SortCol.Equals("SiteName"))
                        {
                            orderByClause = "\n ORDER BY E.SiteName desc";
                        }
                        else if (search.SortCol.Equals("TimeZone"))
                        {
                            orderByClause = "\n ORDER BY E.TimeZone desc";

                        }
                        else if (search.SortCol.Equals("CountryName"))
                        {
                            orderByClause = "\n ORDER BY E.CountryName desc";
                        }
                    }

                }

                var joins = @" LEFT Join Users U On U.EmployeeCode = E.EmployeeCode
                               LEFT Join Roles R ON R.RoleId = U.UserRoles";

                var sqlForCount = @"WITH FilteredEmployees AS (
                                        SELECT 
                                            E.*,
                                            R.RoleName,
                                            j.[id] AS ParsedSiteId
                                        FROM dbo.Employee E
                                        LEFT JOIN Users U ON U.EmployeeCode = E.EmployeeCode
                                        LEFT JOIN Roles R ON R.RoleId = U.UserRoles
                                        CROSS APPLY OPENJSON(E.SiteName)
                                        WITH (
                                            id INT,
                                            name NVARCHAR(200)
                                        ) AS j
                                        WHERE (E.Status = 1 OR E.Status = 2) " + SitesWhereClause
                                   + @" )
                                    SELECT 
                                         Count(E.Id)
                                    FROM FilteredEmployees E "
                                   + joins
                                   + whereClause;


                using var connection = _context.CreateConnection();
                connection.Open();
                var totalCount = await connection.QuerySingleAsync<int>(sqlForCount, search);

                var sqlForAllCount = @"SELECT COUNT(E.Id) FROM dbo.Employee E WHERE E.EmploymentStatus IS NULL OR Lower(E.EmploymentStatus) != 'contractor'";


                var AllCount = await connection.QuerySingleAsync<int>(sqlForAllCount, search);


                var sqlForActiveCount = @"SELECT COUNT(E.Id) FROM dbo.Employee E Where E.Status = 1 AND (E.EmploymentStatus IS NULL OR Lower(E.EmploymentStatus) != 'contractor')";


                var ActiveCount = await connection.QuerySingleAsync<int>(sqlForActiveCount, search);


                var sqlForAllContarctorCount = @"SELECT COUNT(E.Id) FROM dbo.Employee E where Lower(E.EmploymentStatus) = 'contractor'";


                var AllContractorCount = await connection.QuerySingleAsync<int>(sqlForAllContarctorCount, search);


                var sqlForActiveContractorCount = @"SELECT COUNT(E.Id) FROM dbo.Employee E Where E.Status = 1 AND Lower(E.EmploymentStatus) = 'contractor'";


                var ActiveContractorCount = await connection.QuerySingleAsync<int>(sqlForActiveContractorCount, search);
                //connection.Close();

                var sql = @"WITH FilteredEmployees AS (
                                SELECT 
                                    E.*,
                                    R.RoleName,
                                    j.[id] AS ParsedSiteId
                                FROM dbo.Employee E
                                LEFT JOIN Users U ON U.EmployeeCode = E.EmployeeCode
                                LEFT JOIN Roles R ON R.RoleId = U.UserRoles
                                CROSS APPLY OPENJSON(E.SiteName)
                                WITH (
                                    id INT,
                                    name NVARCHAR(200)
                                ) AS j
                                WHERE (E.Status = 1 OR E.Status = 2) " + SitesWhereClause
                           + @" )
                            SELECT 
                                 Distinct(E.Id)
                                ,E.ProfilePhotoUrl
                                ,E.EmployeeCode
                                ,E.FirstName
                                ,E.LastName
                                ,E.HiringDate
                                ,E.DOB
                                ,E.Gender
                                ,E.Email
                                ,E.PhoneNumber
                                ,E.City
                                ,E.PostalCode
                                ,E.DepartmentId
                                ,E.DepartmentName
                                ,E.SiteId
                                ,E.SiteName
                                ,E.Address
                                ,E.PositionId
                                ,E.PositionName
                                ,E.MaritalStatus
                                ,E.ManagerId
                                ,E.ManagerName
                                ,E.AlternativeEmail
                                ,E.ProbationDateStart
                                ,E.ProbationDateEnd
                                ,E.EmploymentStatusId
                                ,E.EmploymentStatus
                                ,E.EmploymentLevelId
                                ,E.EmploymentLevel
                                ,E.CreatedById
                                ,E.CreatedBy
                                ,E.CreatedDate
                                ,E.ModifiedById
                                ,E.ModifiedBy
                                ,E.ModifiedDate
                                ,E.Status
                                ,E.RoleName
                                ,E.IsBlocked
                            FROM FilteredEmployees E"
                            + joins
                            + whereClause
                            + orderByClause
                            + "\n OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;";

                search.Offset = search.PageNumber * search.PageSize;
                var data = await connection.QueryAsync<Employee>(sql, search);
                var EmployeeList = data.ToList<Employee>();
                //var data = db.Database.SqlQuery<Sites>(sql, sqlParams.ToArray()).ToList();
                return new Tuple<List<Employee>, int, int, int, int, int>(EmployeeList, totalCount, AllCount, ActiveCount, AllContractorCount, ActiveContractorCount);
            }
            catch (Exception ex)
            {
                throw ex;
            }
        }


        [HttpGet("Delete")]
        public async Task<IActionResult> Delete([FromQuery] int id, [FromQuery] bool blockUsers = false)
        {
            try
            {
                var loggedInUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var firstName = HttpContext.Session.GetString("FirstName");
                var lastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{firstName} {lastName}";
                using var connection = _context.CreateConnection();
                connection.Open();
                var proc = blockUsers ? "sp_BlockUsers" : "sp_UnBlockUsers";

                var parameters = new DynamicParameters();
                parameters.Add("Id", id);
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
                    Message = blockUsers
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

using Dapper;
using DocumentFormat.OpenXml.Drawing;
using DocumentFormat.OpenXml.Office2010.Excel;
using DocumentFormat.OpenXml.Spreadsheet;
using DocumentFormat.OpenXml.Wordprocessing;
using HrManagement.ApplicationSetting;
using HrManagement.Data;
using HrManagement.Helpers;
using HrManagement.Models;
using Humanizer;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Globalization;
using System.Linq;
using System.Text;
using static NuGet.Packaging.PackagingConstants;

namespace HrManagement.WebApi
{
    [Route("api/[controller]")]
    [ApiController]
    public class ScheduleManagementAPIController : ControllerBase
    {
        private readonly DataContext _context;
        private readonly IWebHostEnvironment _webHostEnvironment;
        private readonly Email _email;
        private readonly IConfiguration _configuration;
        private readonly IWebHostEnvironment _env;

        public ScheduleManagementAPIController(DataContext context, IWebHostEnvironment webHostEnvironment, IConfiguration configuration, IWebHostEnvironment env, Email email)
        {
            _context = context;
            _webHostEnvironment = webHostEnvironment;
            _configuration = configuration;
            _env = env;
            _email = email;
        }
        [HttpPost("UpsertSchedule")]
        public async Task<IActionResult> UpsertSchedule([FromBody] EmployeeSchedule request)
        {
            var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
            var createdByName = $"{HttpContext.Session.GetString("FirstName")} {HttpContext.Session.GetString("LastName")}";
            try
            {
                using var connection = _context.CreateConnection();
                connection.Open();
                var idForCheck = (request.Id.HasValue && request.Id.Value > 0) ? request.Id : null;
                const string conflictSql = @";WITH ExistingSlots AS (
    -- Extra slots with multiple dates
    SELECT 
        s.Id,
        s.EmployeeCode,
        TRY_CONVERT(DATE, d.value, 103) AS SlotDate, -- each date in Extra.dates[]
        CAST(ex.Start AS TIME) AS StartTime,
        CAST(ex.[End] AS TIME) AS EndTime,
        ex.Assigned
    FROM EmployeeSchedule s
    OUTER APPLY OPENJSON(s.EmployeeHoursJson, '$.Extra')
    WITH (
        Start NVARCHAR(5) '$.start',
        [End] NVARCHAR(5) '$.end',
        Assigned BIT '$.assigned',
        Date NVARCHAR(MAX) '$.date' AS JSON
    ) ex
    OUTER APPLY OPENJSON(ex.Date) d -- expand the dates array
    WHERE s.EmployeeCode = @EmployeeCode
      AND s.IsActive = 1
      AND s.StartDate <= @EndDate
      AND s.EndDate >= @StartDate
      AND (@Id IS NULL OR @Id = 0 OR s.Id <> @Id)

    UNION ALL

    -- Weekday slots with explicit dates[]
    SELECT 
        s.Id,
        s.EmployeeCode,
        TRY_CONVERT(DATE, d.Date, 103) AS SlotDate,
        CAST(r.Start AS TIME) AS StartTime,
        CAST(r.[End] AS TIME) AS EndTime,
        r.Assigned
    FROM EmployeeSchedule s
    CROSS APPLY OPENJSON(s.EmployeeHoursJson) daysRaw
    CROSS APPLY (SELECT daysRaw.[key] AS DayName, daysRaw.value AS DayValue) djson
    OUTER APPLY OPENJSON(djson.DayValue, '$.ranges')
    WITH (
        Start NVARCHAR(5) '$.start',
        [End] NVARCHAR(5) '$.end',
        Assigned BIT '$.assigned'
    ) r
    OUTER APPLY OPENJSON(djson.DayValue, '$.dates') dRaw
    OUTER APPLY (SELECT dRaw.value AS Date) d
    WHERE s.EmployeeCode = @EmployeeCode
      AND s.IsActive = 1
      AND s.StartDate <= @EndDate
      AND s.EndDate >= @StartDate
      AND (@Id IS NULL OR @Id = 0 OR s.Id <> @Id)
),
NewSlots AS (
    -- Extra slots with multiple dates
    SELECT 
        TRY_CONVERT(DATE, d.value, 103) AS SlotDate, -- each date in Extra.dates[]
        CAST(ex.Start AS TIME) AS StartTime,
        CAST(ex.[End] AS TIME) AS EndTime,
        ex.Assigned
    FROM OPENJSON(@EmployeeHoursJson, '$.Extra')
    WITH (
        Start NVARCHAR(5) '$.start',
        [End] NVARCHAR(5) '$.end',
        Assigned BIT '$.assigned',
        Date NVARCHAR(MAX) '$.date' AS JSON
    ) ex
    OUTER APPLY OPENJSON(ex.Date) d -- expand the dates array

    UNION ALL

    -- Weekday slots with explicit dates[]
    SELECT 
        TRY_CONVERT(DATE, d.Date, 103) AS SlotDate,
        CAST(r.Start AS TIME) AS StartTime,
        CAST(r.[End] AS TIME) AS EndTime,
        r.Assigned
    FROM OPENJSON(@EmployeeHoursJson) daysRaw
    CROSS APPLY (SELECT daysRaw.[key] AS DayName, daysRaw.value AS DayValue) djson
    OUTER APPLY OPENJSON(djson.DayValue, '$.ranges')
    WITH (
        Start NVARCHAR(5) '$.start',
        [End] NVARCHAR(5) '$.end',
        Assigned BIT '$.assigned'
    ) r
    OUTER APPLY OPENJSON(djson.DayValue, '$.dates') dRaw
    OUTER APPLY (SELECT dRaw.value AS Date) d
)
SELECT DISTINCT
    e.Id,
    e.EmployeeCode,
    e.SlotDate AS ExistingDate,
    n.SlotDate AS NewDate,
    e.StartTime AS ExistingStart,
    e.EndTime AS ExistingEnd,
    n.StartTime AS NewStart,
    n.EndTime AS NewEnd
FROM ExistingSlots e
JOIN NewSlots n
  ON e.SlotDate = n.SlotDate
 AND e.Assigned = 1
 AND n.Assigned = 1
 AND e.StartTime < n.EndTime
 AND e.EndTime > n.StartTime;
";

                var conflicts = await connection.QueryAsync(conflictSql, new
                {
                    request.EmployeeCode,
                    request.StartDate,
                    request.EndDate,
                    request.EmployeeHoursJson,
                    Id = idForCheck
                });
                if (conflicts.Any())
                {
                    return Conflict(new
                    {
                        StatusCode = 409,
                        Message = "Schedule conflict found for the same day, slot, and overlapping time range.",
                        Conflicts = conflicts
                    });
                }
                var schedule = new EmployeeSchedule
                {
                    Id = request.Id,
                    EmployeeCode = request.EmployeeCode,
                    EmployeeName = request.EmployeeName,
                    SiteId = request.SiteId,
                    SiteName = request.SiteName,
                    StartDate = request.StartDate,
                    EndDate = request.EndDate,
                    EmployeeHoursJson = request.EmployeeHoursJson,
                    CreatedById = loggedinUserId,
                    CreatedBy = createdByName,
                    CreatedDate = DateTime.UtcNow,
                    ModifiedById = loggedinUserId,
                    ModifiedBy = createdByName,
                    ModifiedDate = DateTime.UtcNow,
                    IsActive = true,
                    IsActiveApproved = false
                };
                if (idForCheck > 0)
                {
                    const string updateSql = @"
                                    UPDATE EmployeeSchedule
                                    SET
                                        EmployeeCode = @EmployeeCode,
                                        EmployeeName = @EmployeeName,
                                        SiteId = @SiteId,
                                        SiteName = @SiteName,
                                        StartDate = @StartDate,
                                        EndDate = @EndDate,
                                        EmployeeHoursJson = @EmployeeHoursJson,
                                        ModifiedById = @ModifiedById,
                                        ModifiedBy = @ModifiedBy,
                                        ModifiedDate = @ModifiedDate,
                                        IsActive = @IsActive,
                                        IsActiveApproved = @IsActiveApproved
                                    WHERE Id = @Id";

                    await connection.ExecuteAsync(updateSql, schedule);
                    _ = Task.Run(() => AddScheduleNotification(schedule, "updated", loggedinUserId));
                    _ = Task.Run(() => SendScheduleEmail(schedule, "updated"));
                    return Ok(new { StatusCode = 200, Message = "Schedule Updated successfully" });
                }
                else
                {
                    const string insertSql = @"
                          INSERT INTO EmployeeSchedule
                          (EmployeeCode, EmployeeName, SiteId, SiteName, StartDate, EndDate, EmployeeHoursJson,
                          CreatedById, CreatedBy, CreatedDate, ModifiedById, ModifiedBy, ModifiedDate,
                          IsActive, IsActiveApproved)
                          VALUES
                          (@EmployeeCode, @EmployeeName, @SiteId, @SiteName, @StartDate, @EndDate, @EmployeeHoursJson,
                          @CreatedById, @CreatedBy, @CreatedDate, @ModifiedById, @ModifiedBy, @ModifiedDate,
                          @IsActive, @IsActiveApproved)";

                    await connection.ExecuteAsync(insertSql, schedule);
                    _ = Task.Run(() => AddScheduleNotification(schedule, "created", loggedinUserId));
                    _ = Task.Run(() => SendScheduleEmail(schedule, "created"));
                    return Ok(new { StatusCode = 200, Message = "Schedule created successfully" });
                }

            }
            catch (Exception ex)
            {
                return StatusCode(500, new { StatusCode = 500, Message = ex.Message });
            }

        }
        private async Task AddScheduleNotification(EmployeeSchedule schedule, string action, int loggedinUserId)
        {
            try
            {
                var notificationQuery = @"INSERT INTO Notifications
                                        (NotificationType, NotificationDescription, NotificationUrl, EmployeeCode, CreatedDate, IsActive)
                                        VALUES
                                        (@NotificationType, @NotificationDescription, @NotificationUrl, @EmployeeCode, @CreatedDate, @IsActive)";

                var notification = new
                {
                    NotificationType = "Schedule",
                    NotificationDescription = $"A schedule has been {action} for {schedule.EmployeeName} at {schedule.SiteName} from {schedule.StartDate?.ToString("MMM dd, yyyy")} to {schedule.EndDate?.ToString("MMM dd, yyyy")}",
                    NotificationUrl = $"Home/MySchedule",
                    EmployeeCode = schedule.EmployeeCode,
                    CreatedDate = DateTime.UtcNow,
                    IsActive = true
                };

                using var connection = _context.CreateConnection();
                connection.Open();
                await connection.ExecuteAsync(notificationQuery, notification);
                connection.Close();
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
            }
        }

        private async Task SendScheduleEmail(EmployeeSchedule schedule, string action)
        {
            try
            {
                var emailQuery = @"SELECT Email FROM Employee WHERE EmployeeCode = @EmployeeCode";
                using var connection = _context.CreateConnection();
                connection.Open();
                var employeeEmail = await connection.QueryFirstOrDefaultAsync<string>(emailQuery, new { schedule.EmployeeCode });
                connection.Close();

                if (!string.IsNullOrEmpty(employeeEmail))
                {
                    var subject = $"Schedule {action} - HR Management System";

                    // Parse EmployeeHoursJson
                    var employeeHours = new Dictionary<string, dynamic>();
                    if (!string.IsNullOrEmpty(schedule.EmployeeHoursJson))
                    {
                        employeeHours = JsonConvert.DeserializeObject<Dictionary<string, dynamic>>(schedule.EmployeeHoursJson);
                    }

                    // Collect assigned dates with slots
                    var assignedDates = new Dictionary<DateTime, (string dayName, List<(string start, string end)> slots)>();

                    foreach (var kvp in employeeHours)
                    {
                        var dayName = kvp.Key;
                        var daySchedule = kvp.Value;
                        var ranges = daySchedule?.ranges;
                        var dates = daySchedule?.dates;

                        if (daySchedule != null && daySchedule.open == true && ranges != null && dates != null)
                        {
                            foreach (var d in dates)
                            {
                                string dateString = d.ToString();
                                if (DateTime.TryParseExact(dateString, "dd/MM/yyyy", CultureInfo.InvariantCulture,
                                    DateTimeStyles.None, out DateTime date))
                                {
                                    foreach (var r in ranges)
                                    {
                                        if (r.assigned == true)
                                        {
                                            if (!assignedDates.ContainsKey(date))
                                                assignedDates[date] = (dayName, new List<(string, string)>());

                                            assignedDates[date].slots.Add((r.start.ToString(), r.end.ToString()));
                                        }
                                    }
                                }
                            }
                        }
                    }

                    var rows = new StringBuilder();
                    bool isOddRow = false;

                    if (assignedDates.Any())
                    {
                        foreach (var kvp in assignedDates.OrderBy(x => x.Key))
                        {
                            var date = kvp.Key;
                            var dayName = kvp.Value.dayName;
                            var slots = kvp.Value.slots;

                            string bgColor = isOddRow ? "#f9f9f9" : "#ffffff";
                            isOddRow = !isOddRow;

                            // Combine all slots into one cell with bullet separator
                            var slotText = string.Join(" • ", slots.Select(s =>
                                $"{FormatTimeAmPm(s.start)} – {FormatTimeAmPm(s.end)}"));

                            rows.Append($@"
<tr style='background-color:{bgColor};'>
    <td style='padding:8px; border-bottom:1px solid #ddd;'>{date:MMM dd, yyyy}</td>
    <td style='padding:8px; border-bottom:1px solid #ddd;'>{dayName}</td>
    <td style='padding:8px; border-bottom:1px solid #ddd;'>{slotText}</td>
</tr>");
                        }
                    }
                    else
                    {
                        rows.Append(@"
<tr>
    <td colspan='3' style='padding:12px; border:1px solid #ddd; text-align:center;'>
        No assigned shifts in this period
    </td>
</tr>");
                    }

                    var scheduleTable = $@"
<table width='100%' cellpadding='0' cellspacing='0' style='border-collapse: collapse; font-family: Arial, sans-serif; font-size:13px;'>
    <thead>
        <tr style='background-color: #2c6abf; color: white;'>
            <th align='left' style='padding: 8px; border-bottom: 2px solid #1f4e8c;'>Date</th>
            <th align='left' style='padding: 8px; border-bottom: 2px solid #1f4e8c;'>Day</th>
            <th align='left' style='padding: 8px; border-bottom: 2px solid #1f4e8c;'>Time(s)</th>
        </tr>
    </thead>
    <tbody>
        {rows}
    </tbody>
</table>";

                    var body = $@"
<html>
<body style='font-family: Arial, sans-serif; color: #333; line-height: 1.5;'>
    <p>Dear {schedule.EmployeeName},</p>
    <p>Your schedule has been <strong>{action}</strong> with the following details:</p>
    <ul>
        <li><strong>Site:</strong> {schedule.SiteName}</li>
        <li><strong>Start Date:</strong> {schedule.StartDate?.ToString("MMM dd, yyyy") ?? "N/A"}</li>
        <li><strong>End Date:</strong> {schedule.EndDate?.ToString("MMM dd, yyyy") ?? "N/A"}</li>
    </ul>

    <h3 style='color:#2c6abf;'>Assigned Schedule:</h3>
    {scheduleTable}

    <p>Please log in to the HR Management System to view your updated schedule:
        <a href='https://hrms.chestermerephysio.ca/' target='_blank' style='color:#2c6abf; text-decoration:none;'>hrms.chestermerephysio.ca</a>
    </p>

    <p>Best regards,<br><strong>Revital Health HR Management System</strong></p>
</body>
</html>";

                    await _email.SendEmailAsync(
                        from: "info@hrms.chestermerephysio.ca",
                        toname: schedule.EmployeeName,
                        to: employeeEmail,
                        cc: null,
                        bcc: null,
                        subject: subject,
                        body: body,
                        AttachmentsPaths: null,
                        IsBodyHtml: true,
                        delimitter: ';',
                        ApplicationSettings.NotificationsPermission.SendScheduleEmail
                    );
                }
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
            }
        }

        /// <summary>
        /// Converts "HH:mm" to "hh:mm tt" (AM/PM)
        /// </summary>
        private string FormatTimeAmPm(string time)
        {
            if (DateTime.TryParse(time, out var dt))
            {
                return dt.ToString("hh:mm tt"); // e.g., 09:00 AM
            }
            return time;
        }


        [HttpPost("GetManageScheduleData")]
        public async Task<IActionResult> GetManageScheduleData(ManageScheduleFilters filters)
        {
            try
            {
                DataTableResponce dtr = new DataTableResponce();
                var tuple = await FilterManageSchduleData(filters);
                dtr.iTotalRecords = tuple.Item2;
                dtr.iTotalDisplayRecords = tuple.Item2;
                dtr.aaData = tuple.Item1;
                return Ok(dtr);

            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }

        [HttpPost("GetScheduleEmployeeProfile")]
        public async Task<IActionResult> GetScheduleEmployeeProfile(ManageScheduleFilters filters)
        {
            try
            {
                DataTableResponce dtr = new DataTableResponce();
                var tuple = await SchduleDataEmployeeProfile(filters);
                dtr.iTotalRecords = tuple.Item2;
                dtr.iTotalDisplayRecords = tuple.Item2;
                dtr.aaData = tuple.Item1;
                return Ok(dtr);

            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }
        private async Task<Tuple<List<EmployeeSchedule>, int>> SchduleDataEmployeeProfile(ManageScheduleFilters search)
        {
            //var timezoneoffset = Convert.ToInt32(HttpContext.Current.Request.Cookies["timeZoneOffsetCookie"].Value);
            try
            {
                var sqlParams = new List<SqlParameter>();
                var sqlParams1 = new List<SqlParameter>();

                var whereClause = $" Where ES.IsActiveApproved = 0";

                if (search.EmployeeCode != null && search.EmployeeCode.Count > 0)
                {
                    whereClause += "\n AND ES.EmployeeCode IN (" + string.Join(", ", search.EmployeeCode) + ")  \r\n";
                    sqlParams.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams1.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                }

                if (search.StartDate.HasValue)
                {
                    var startDate = DateTime.ParseExact(search.StartDate.Value.ToString("yyyy-MM-dd") + " 00:00:00", "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
                    search.StartDate = startDate;
                    whereClause += "\n AND ( @StartDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    sqlParams.Add(new SqlParameter("@StartDate", search.StartDate));
                    sqlParams1.Add(new SqlParameter("@StartDate", search.StartDate));
                }
                if (search.EndDate.HasValue)
                {
                    var endDate = DateTime.ParseExact(search.EndDate.Value.ToString("yyyy-MM-dd") + " 23:59:59", "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
                    search.EndDate = endDate;
                    whereClause += "\n     OR @EndDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    whereClause += "\n     OR ES.StartDate >= @StartDate AND ES.EndDate <= @EndDate)\r\n";
                    sqlParams.Add(new SqlParameter("@EndDate", search.EndDate));
                    sqlParams1.Add(new SqlParameter("@EndDate", search.EndDate));
                }

                whereClause += @"
                               AND MONTH(ES.ModifiedDate) = MONTH(GETDATE())
                               AND YEAR(ES.ModifiedDate) = YEAR(GETDATE())
                               AND IsActive=1
                               ";

                var orderByClause = " ";

                if (string.IsNullOrEmpty(search.SortCol))
                {
                    orderByClause = "\n ORDER BY ES.ModifiedDate DESC";

                }
                else
                {
                    if (search.sSortDir_0.Equals("asc"))
                    {
                        if (search.SortCol.Equals("EmployeeCode"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeCode asc";
                        }
                        else if (search.SortCol.Equals("EmployeeName"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeName asc";

                        }
                        else if (search.SortCol.Equals("StartDate"))
                        {
                            orderByClause = "\n ORDER BY ES.StartDate asc";
                        }
                        else if (search.SortCol.Equals("EndDate"))
                        {
                            orderByClause = "\n ORDER BY ES.EndDate asc";
                        }
                    }
                    if (search.sSortDir_0.Equals("desc"))
                    {
                        if (search.SortCol.Equals("EmployeeCode"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeCode desc";
                        }
                        else if (search.SortCol.Equals("EmployeeName"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeName desc";

                        }
                        else if (search.SortCol.Equals("StartDate"))
                        {
                            orderByClause = "\n ORDER BY ES.StartDate desc";
                        }
                        else if (search.SortCol.Equals("EndDate"))
                        {
                            orderByClause = "\n ORDER BY ES.EndDate desc";
                        }
                    }

                }

                var joins = @"";

                var sqlForCount = @"SELECT COUNT(ES.Id) FROM dbo.EmployeeSchedule ES "
                   + joins
                   + whereClause;


                using var connection = _context.CreateConnection();
                connection.Open();
                var totalCount = await connection.QuerySingleAsync<int>(sqlForCount, search);
                //connection.Close();

                var sql = @"SELECT
                        ES.Id
                            ,ES.EmployeeCode
                            ,ES.EmployeeName
                            ,ES.SiteId
                            ,ES.SiteName
                            ,ES.StartDate
                            ,ES.EndDate
                            ,ES.StartTime
                            ,ES.EndTime
                            ,ES.OnDays
                            ,ES.OffDays
                            ,ES.CreatedById
                            ,ES.CreatedBy
                            ,ES.CreatedDate
                            ,ES.ModifiedById
                            ,ES.ModifiedBy
                            ,ES.ModifiedDate
                            ,ES.IsActive
                            ,ES.IsActiveApproved
                            ,ES.EvenStartTime
                            ,ES.EvenEndTime
                            ,ES.Type
                            ,ES.WeekendDays
                            ,ES.WeekendStartTime
                            ,ES.WeekendEndTime
                            ,ES.AdditionalDays
                            ,ES.AdditionalStartTime
                            ,ES.AdditionalEndTime
                            ,ES.EmployeeHoursJson
                            FROM dbo.EmployeeSchedule ES"
                            + joins
                            + whereClause
                            + orderByClause
                            + "\n OFFSET @iDisplayStart ROWS FETCH NEXT @iDisplayLength ROWS ONLY;";
                var data = await connection.QueryAsync<EmployeeSchedule>(sql, search);
                var EmployeeScheduleList = data.ToList<EmployeeSchedule>();
                //var data = db.Database.SqlQuery<Sites>(sql, sqlParams.ToArray()).ToList();
                return new Tuple<List<EmployeeSchedule>, int>(EmployeeScheduleList, totalCount);
            }
            catch (Exception ex)
            {
                throw ex;
            }
        }
        private async Task<Tuple<List<EmployeeSchedule>, int>> FilterManageSchduleData(ManageScheduleFilters search)
        {
            //var timezoneoffset = Convert.ToInt32(HttpContext.Current.Request.Cookies["timeZoneOffsetCookie"].Value);
            try
            {
                var sqlParams = new List<SqlParameter>();
                var sqlParams1 = new List<SqlParameter>();

                var whereClause = $" Where ES.IsActiveApproved = 0";

                if (search.EmployeeCode != null && search.EmployeeCode.Count > 0)
                {
                    whereClause += "\n AND ES.EmployeeCode IN (" + string.Join(", ", search.EmployeeCode) + ")  \r\n";
                    sqlParams.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams1.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                }

                if (search.SiteId != null && search.SiteId.Count > 0)
                {
                    whereClause += "\n AND ES.SiteId IN (" + string.Join(", ", search.SiteId) + ")  \r\n";
                    sqlParams.Add(new SqlParameter("@SiteId", search.SiteId));
                    sqlParams1.Add(new SqlParameter("@SiteId", search.SiteId));
                }



                if (search.StartDate.HasValue)
                {
                    var startDate = DateTime.ParseExact(search.StartDate.Value.ToString("yyyy-MM-dd") + " 00:00:00", "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
                    search.StartDate = startDate;
                    whereClause += "\n AND ( @StartDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    sqlParams.Add(new SqlParameter("@StartDate", search.StartDate));
                    sqlParams1.Add(new SqlParameter("@StartDate", search.StartDate));
                }
                if (search.EndDate.HasValue)
                {
                    var endDate = DateTime.ParseExact(search.EndDate.Value.ToString("yyyy-MM-dd") + " 23:59:59", "yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
                    search.EndDate = endDate;
                    whereClause += "\n     OR @EndDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    whereClause += "\n     OR ES.StartDate >= @StartDate AND ES.EndDate <= @EndDate)\r\n";
                    sqlParams.Add(new SqlParameter("@EndDate", search.EndDate));
                    sqlParams1.Add(new SqlParameter("@EndDate", search.EndDate));
                }


                var orderByClause = " ";

                if (string.IsNullOrEmpty(search.SortCol))
                {
                    orderByClause = "\n ORDER BY ES.ModifiedDate DESC";

                }
                else
                {
                    if (search.sSortDir_0.Equals("asc"))
                    {
                        if (search.SortCol.Equals("EmployeeCode"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeCode asc";
                        }
                        else if (search.SortCol.Equals("EmployeeName"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeName asc";

                        }
                        else if (search.SortCol.Equals("StartDate"))
                        {
                            orderByClause = "\n ORDER BY ES.StartDate asc";
                        }
                        else if (search.SortCol.Equals("EndDate"))
                        {
                            orderByClause = "\n ORDER BY ES.EndDate asc";
                        }
                    }
                    if (search.sSortDir_0.Equals("desc"))
                    {
                        if (search.SortCol.Equals("EmployeeCode"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeCode desc";
                        }
                        else if (search.SortCol.Equals("EmployeeName"))
                        {
                            orderByClause = "\n ORDER BY ES.EmployeeName desc";

                        }
                        else if (search.SortCol.Equals("StartDate"))
                        {
                            orderByClause = "\n ORDER BY ES.StartDate desc";
                        }
                        else if (search.SortCol.Equals("EndDate"))
                        {
                            orderByClause = "\n ORDER BY ES.EndDate desc";
                        }
                    }

                }

                var joins = @"";

                var sqlForCount = @"SELECT COUNT(ES.Id) FROM dbo.EmployeeSchedule ES "
                   + joins
                   + whereClause;


                using var connection = _context.CreateConnection();
                connection.Open();
                var totalCount = await connection.QuerySingleAsync<int>(sqlForCount, search);
                //connection.Close();

                var sql = @"SELECT
                        ES.Id
                            ,ES.EmployeeCode
                            ,ES.EmployeeName
                            ,ES.SiteId
                            ,ES.SiteName
                            ,ES.StartDate
                            ,ES.EndDate
                            ,ES.StartTime
                            ,ES.EndTime
                            ,ES.OnDays
                            ,ES.OffDays
                            ,ES.CreatedById
                            ,ES.CreatedBy
                            ,ES.CreatedDate
                            ,ES.ModifiedById
                            ,ES.ModifiedBy
                            ,ES.ModifiedDate
                            ,ES.IsActive
                            ,ES.IsActiveApproved
                            ,ES.EvenStartTime
                            ,ES.EvenEndTime
                            ,ES.Type
                            ,ES.WeekendDays
                            ,ES.EmployeeHoursJson
                            FROM dbo.EmployeeSchedule ES"
                            + joins
                            + whereClause
                            + orderByClause
                            + "\n OFFSET @iDisplayStart ROWS FETCH NEXT @iDisplayLength ROWS ONLY;";
                var data = await connection.QueryAsync<EmployeeSchedule>(sql, search);
                var EmployeeScheduleList = data.ToList<EmployeeSchedule>();
                //var data = db.Database.SqlQuery<Sites>(sql, sqlParams.ToArray()).ToList();
                return new Tuple<List<EmployeeSchedule>, int>(EmployeeScheduleList, totalCount);
            }
            catch (Exception ex)
            {
                throw ex;
            }
        }

        [HttpPost("GetSchedule")]
        public async Task<IActionResult> GetSchedule(ScheduleFilters filters)
        {
            try
            {
                var schedule = await FilterSchduleData(filters);

                var scheduleRoster = await CreateScheduleRoster(schedule);
                //return Ok(scheduleRoster);
                return StatusCode(200, new
                {
                    StatusCode = 200,
                    Data = scheduleRoster
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }

        private async Task<List<EmployeeSchedule>?> FilterSchduleData(ScheduleFilters search)
        {
            //var timezoneoffset = Convert.ToInt32(HttpContext.Current.Request.Cookies["timeZoneOffsetCookie"].Value);

            try
            {
                var sqlParams = new List<SqlParameter>();
                var sqlParams1 = new List<SqlParameter>();

                var whereClause = $" Where Es.IsActiveApproved = 0";


                if (search.EmployeeCode != null && search.EmployeeCode != 0)
                {
                    whereClause += "\n AND ES.EmployeeCode = @EmployeeCode  \r\n";
                    sqlParams.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams1.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                }
                if (search.StartDate.HasValue)
                {
                    var startDate = DateTime.ParseExact(search.StartDate.Value.ToString("YYYY-MM-DD") + " 00:00:00", "YYYY-MM-DD HH:mm:ss", CultureInfo.InvariantCulture);
                    search.StartDate = startDate;
                    whereClause += "\n AND ( @StartDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    sqlParams.Add(new SqlParameter("@StartDate", search.StartDate));
                    sqlParams1.Add(new SqlParameter("@StartDate", search.StartDate));
                }
                if (search.EndDate.HasValue)
                {
                    var endDate = DateTime.ParseExact(search.EndDate.Value.ToString("YYYY-MM-DD") + " 23:59:59", "YYYY-MM-DD HH:mm:ss", CultureInfo.InvariantCulture);
                    search.EndDate = endDate;
                    whereClause += "\n     OR @EndDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    whereClause += "\n     OR ES.StartDate >= @StartDate AND ES.EndDate <= @EndDate)\r\n";
                    sqlParams.Add(new SqlParameter("@EndDate", search.EndDate));
                    sqlParams1.Add(new SqlParameter("@EndDate", search.EndDate));
                }


                var orderByClause = " ";
                var joins = @"";


                using var connection = _context.CreateConnection();
                connection.Open();

                var sql = @"SELECT * FROM dbo.EmployeeSchedule ES"
                            + joins
                            + whereClause;
                var data = await connection.QueryAsync<EmployeeSchedule>(sql, search);
                var EmployeeScheduleList = data.ToList<EmployeeSchedule>();
                //var data = db.Database.SqlQuery<Sites>(sql, sqlParams.ToArray()).ToList();
                return new List<EmployeeSchedule>(EmployeeScheduleList);
            }
            catch (Exception ex)
            {
                throw ex;
            }
        }

        [HttpPost("GetSupervisorsSchedule")]
        public async Task<IActionResult> GetSupervisorsSchedule(ScheduleFilters filters)
        {
            try
            {
               
                var schedule = await FilterSupervisorsSchduleData(filters);

                var scheduleRoster = await CreateScheduleRoster(schedule);
                //return Ok(scheduleRoster);
                return StatusCode(200, new
                {
                    StatusCode = 200,
                    Data = scheduleRoster
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }


        private async Task<List<EmployeeSchedule>?> FilterSupervisorsSchduleData(ScheduleFilters search)
        {
            //var timezoneoffset = Convert.ToInt32(HttpContext.Current.Request.Cookies["timeZoneOffsetCookie"].Value);

            try
            {
                var sqlParams = new List<SqlParameter>();
                var sqlParams1 = new List<SqlParameter>();

                var whereClause = $" Where ES.IsActiveApproved = 0";

                if (search.EmployeeCode != null && search.EmployeeCode != 0 && search.SiteId != null)
                {
                    whereClause += "\n AND (ES.EmployeeCode = @EmployeeCode AND ES.SiteId = @SiteId)  \r\n";
                    sqlParams.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams1.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams.Add(new SqlParameter("@SiteId", search.SiteId));
                    sqlParams1.Add(new SqlParameter("@SiteId", search.SiteId));
                }
                if (search.EmployeeCode != null && search.EmployeeCode != 0 && search.SiteId == null)
                {
                    whereClause += "\n AND ES.EmployeeCode = @EmployeeCode  \r\n";
                    sqlParams.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                    sqlParams1.Add(new SqlParameter("@EmployeeCode", search.EmployeeCode));
                }

                if ((search.EmployeeCode == null || search.EmployeeCode == 0) && search.SiteId != null)
                {
                    whereClause += "\n AND ES.SiteId = @SiteId  \r\n";
                    sqlParams.Add(new SqlParameter("@SiteId", search.SiteId));
                    sqlParams1.Add(new SqlParameter("@SiteId", search.SiteId));
                }

                if (search.StartDate.HasValue)
                {
                    var startDate = DateTime.ParseExact(search.StartDate.Value.ToString("YYYY-MM-DD") + " 00:00:00", "YYYY-MM-DD HH:mm:ss", CultureInfo.InvariantCulture);
                    search.StartDate = startDate;
                    whereClause += "\n AND ( @StartDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    sqlParams.Add(new SqlParameter("@StartDate", search.StartDate));
                    sqlParams1.Add(new SqlParameter("@StartDate", search.StartDate));
                }
                if (search.EndDate.HasValue)
                {
                    var endDate = DateTime.ParseExact(search.EndDate.Value.ToString("YYYY-MM-DD") + " 23:59:59", "YYYY-MM-DD HH:mm:ss", CultureInfo.InvariantCulture);
                    search.EndDate = endDate;
                    whereClause += "\n     OR @EndDate BETWEEN ES.StartDate AND ES.EndDate \r\n";
                    whereClause += "\n     OR ES.StartDate >= @StartDate AND ES.EndDate <= @EndDate)\r\n";
                    sqlParams.Add(new SqlParameter("@EndDate", search.EndDate));
                    sqlParams1.Add(new SqlParameter("@EndDate", search.EndDate));
                }


                var orderByClause = " ";
                var joins = @" Left JOIN Employee E ON E.EmployeeCode = Es.EmployeeCode";

                using var connection = _context.CreateConnection();
                connection.Open();

                var sql = @"SELECT
                            ES.Id
                            ,ES.EmployeeCode
                            ,ES.EmployeeName
                            ,ES.SiteId
                            ,ES.SiteName
                            ,ES.StartDate
                            ,ES.EndDate
                            ,ES.StartTime
                            ,ES.EndTime
                            ,ES.OnDays
                            ,ES.OffDays
                            ,ES.CreatedById
                            ,ES.CreatedBy
                            ,ES.CreatedDate
                            ,ES.ModifiedById
                            ,ES.ModifiedBy
                            ,ES.ModifiedDate
                            ,ES.IsActive
                            ,ES.IsActiveApproved
                            ,ES.Type
                            ,ES.WeekendDays
                            ,ES.WeekendStartTime
                            ,ES.WeekendEndTime
                            ,ES.WeekendOnDays
                            ,ES.WeekendOffDays
                            ,ES.AdditionalDays
                            ,ES.AdditionalStartTime
                            ,ES.AdditionalEndTime
                            ,ES.AdditionalOnDays
                            ,ES.AdditionalOffDays
                            ,ES.IsAdditional
                            ,ES.EmployeeHoursJson
                            FROM dbo.EmployeeSchedule ES"
                            + joins
                            + whereClause;
                var data = await connection.QueryAsync<EmployeeSchedule>(sql, search);
                var EmployeeScheduleList = data.ToList<EmployeeSchedule>();
                //var data = db.Database.SqlQuery<Sites>(sql, sqlParams.ToArray()).ToList();
                return new List<EmployeeSchedule>(EmployeeScheduleList);
            }
            catch (Exception ex)
            {
                throw ex;
            }
        }

        private async Task<List<EmployeeScheduleRoster>> CreateScheduleRoster(List<EmployeeSchedule> employeeSchedules)
        {
            var rosters = new List<EmployeeScheduleRoster>();
            try
            {
                foreach (var schedule in employeeSchedules)
                {
                    if (schedule.StartDate == null || schedule.EndDate == null || string.IsNullOrWhiteSpace(schedule.EmployeeHoursJson))
                        continue;

                    var hoursJson = JObject.Parse(schedule.EmployeeHoursJson);

                    foreach (var dayProp in hoursJson.Properties())
                    {
                        var dayName = dayProp.Name;
                        var dayData = dayProp.Value as JObject;

                        if (dayData == null || !(dayData["open"]?.Value<bool>() ?? false))
                            continue;

                        var ranges = dayData["ranges"] as JArray;
                        if (ranges == null) continue;

                        foreach (var range in ranges)
                        {
                            if (!(range["assigned"]?.Value<bool>() ?? false))
                                continue;

                            rosters.Add(new EmployeeScheduleRoster
                            {
                                RosterId = Guid.NewGuid().ToString(),
                                EmployeeCode = schedule.EmployeeCode,
                                EmployeeName = schedule.EmployeeName,
                                SiteId = schedule.SiteId,
                                SiteName = schedule.SiteName,
                                DayName = dayName,
                                StartTime = range["start"]?.ToString(),
                                EndTime = range["end"]?.ToString(),
                                StartDate = schedule.StartDate.Value,
                                EndDate = schedule.EndDate.Value,
                                EmployeeHoursJson = schedule.EmployeeHoursJson
                            });
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                throw new ApplicationException("An error occurred while creating the schedule roster.", ex);
            }

            return rosters;
        }
        private async Task<List<EmployeeScheduleRoster>> CreateScheduleRosterOld(List<EmployeeSchedule> employeeSchedules)
        {
            var rosters = new List<EmployeeScheduleRoster>();

            try
            {
                foreach (var schedule in employeeSchedules)
                {
                    // Skip schedules without valid date range
                    if (schedule.StartDate == null || schedule.EndDate == null)
                        continue;
                    var offDays = JsonConvert.DeserializeObject<List<int>>(schedule.OffDays ?? "[]");
                    var onDays = JsonConvert.DeserializeObject<List<int>>(schedule.OnDays ?? "[]");

                    var weekendOffDays = JsonConvert.DeserializeObject<List<int>>(schedule.WeekendOffDays ?? "[]");
                    var weekendOnDays = JsonConvert.DeserializeObject<List<int>>(schedule.WeekendOnDays ?? "[]");

                    var additionalOffDays = JsonConvert.DeserializeObject<List<int>>(schedule.AdditionalOffDays ?? "[]");
                    var additionalOnDays = JsonConvert.DeserializeObject<List<int>>(schedule.AdditionalOnDays ?? "[]");

                    var weekendDaysList = JsonConvert.DeserializeObject<List<string>>(schedule.WeekendDays ?? "[]") ?? new List<string>();
                    var additionalDaysList = JsonConvert.DeserializeObject<List<string>>(schedule.AdditionalDays ?? "[]") ?? new List<string>();

                    // Parse weekend and additional dates safely
                    var weekendDates = weekendDaysList
                        .Select(s => DateTime.TryParse(s, out var date) ? (DateTime?)date : null)
                        .Where(d => d.HasValue)
                        .Select(d => d.Value.Date)
                        .ToList();

                    var additionalDates = additionalDaysList
                        .Select(s => DateTime.TryParse(s, out var date) ? (DateTime?)date : null)
                        .Where(d => d.HasValue)
                        .Select(d => d.Value.Date)
                        .ToList();

                    DateTime currentDate = schedule.StartDate.Value.Date;
                    DateTime endDate = schedule.EndDate.Value.Date;

                    while (currentDate <= endDate)
                    {
                        int dayOfWeek = (int)currentDate.DayOfWeek;
                        int adjustedDayOfWeek = dayOfWeek == 0 ? 7 : dayOfWeek; // Make Sunday = 7

                        bool isWeekend = weekendDates.Any(d => d == currentDate) || weekendOnDays.Contains(adjustedDayOfWeek);
                        bool isAdditionalDay = additionalDates.Any(d => d == currentDate) || additionalOnDays.Contains(adjustedDayOfWeek);

                        bool isOffDay = (isWeekend && weekendOffDays.Contains(adjustedDayOfWeek)) ||
                                        (!isWeekend && offDays.Contains(adjustedDayOfWeek));

                        // Skip if it's an off day AND not an additional day
                        if (isOffDay && !isAdditionalDay)
                        {
                            currentDate = currentDate.AddDays(1);
                            continue;
                        }

                        string startTime = isAdditionalDay ? schedule.AdditionalStartTime :
                                           isWeekend ? schedule.WeekendStartTime : schedule.StartTime;

                        string endTime = isAdditionalDay ? schedule.AdditionalEndTime :
                                         isWeekend ? schedule.WeekendEndTime : schedule.EndTime;

                        var roster = new EmployeeScheduleRoster
                        {
                            RosterId = Guid.NewGuid().ToString(),
                            EmployeeCode = schedule.EmployeeCode,
                            EmployeeName = schedule.EmployeeName,
                            SiteId = schedule.SiteId,
                            SiteName = schedule.SiteName,
                            Type = schedule.Type,

                            StartDate = BuildDateTime(currentDate, startTime),
                            EndDate = BuildDateTime(currentDate, endTime),

                            WeekendDays = schedule.WeekendDays,
                            WeekendStartTime = schedule.WeekendStartTime,
                            WeekendEndTime = schedule.WeekendEndTime,
                            WeekendOnDays = schedule.WeekendOnDays,
                            WeekendOffDays = schedule.WeekendOffDays,

                            OffDays = schedule.OffDays,
                            OnDays = schedule.OnDays,

                            // Optional
                            IsAdditionalDay = schedule.IsAdditional,
                            AdditionalDays = schedule.AdditionalDays,
                            AdditionalStartTime = schedule.AdditionalStartTime,
                            AdditionalEndTime = schedule.AdditionalEndTime,
                            AdditionalOnDays = schedule.AdditionalOnDays,
                            AdditionalOffDays = schedule.AdditionalOffDays,
                        };

                        rosters.Add(roster);
                        currentDate = currentDate.AddDays(1);
                    }
                }
            }
            catch (Exception ex)
            {
                throw new ApplicationException("An error occurred while creating the schedule roster.", ex);
            }

            return rosters;
        }

        private DateTime BuildDateTime(DateTime date, string? time)
        {
            var safeTime = string.IsNullOrWhiteSpace(time) ? "00:00" : time;
            return DateTime.Parse($"{date:yyyy-MM-dd} {safeTime}");
        }



        [HttpPost("DeleteScheduleById")]
        public async Task<ActionResult> DeleteScheduleById(string Id)
        {
            try
            {

                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");

                var deletequery = @"Update EmployeeSchedule SET
                                   ModifiedById = @ModifiedById
                                  ,ModifiedBy = @ModifiedBy
                                  ,ModifiedDate = @ModifiedDate
                                  ,IsActive = @IsActive
                                   Where Id = @Id";
                var paramas = new { Id = Id, ModifiedById = loggedinUserId, ModifiedBy = loggedinUserFirstName + " " + loggedinUserLastName, ModifiedDate = DateTime.UtcNow, IsActive = false };
                using var connection = _context.CreateConnection();
                connection.Open();
                await connection.ExecuteAsync(deletequery, paramas);
                connection.Close();


                var query = "Select * from EmployeeSchedule where Id = @Id";
                using var _connection = _context.CreateConnection();
                _connection.Open();
                var empschduleData = await connection.QueryFirstOrDefaultAsync<EmployeeSchedule>(query, paramas);
                _connection.Close();

                await SendDeletionEmail(empschduleData);


                return StatusCode(200, new
                {
                    StatusCode = 200,
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }

        [HttpPost("ApproveDeleteScheduleById")]
        public async Task<ActionResult> ApproveDeleteScheduleById(string Id)
        {
            try
            {

                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");

                var _query = @"Select E.Email,E.FirstName, E.LastName from EmployeeSchedule ES
                            JOIN USERS U ON U.UserId = ES.ModifiedById
                            JOIN Employee E ON E.EmployeeCode = U.EmployeeCode
                            Where ES.Id = @Id";

                var _params = new { Id = Id };
                using var _connection = _context.CreateConnection();
                _connection.Open();
                var employee = await _connection.QueryFirstOrDefaultAsync<Employee>(_query, _params);
                _connection.Close();


                var deletequery = @"Update EmployeeSchedule SET
                                   ModifiedById = @ModifiedById
                                  ,ModifiedBy = @ModifiedBy
                                  ,ModifiedDate = @ModifiedDate
                                  ,IsActive = @IsActive
                                  ,IsActiveApproved = @IsActiveApproved
                                   Where Id = @Id";
                var paramas = new { Id = Id, ModifiedById = loggedinUserId, ModifiedBy = loggedinUserFirstName + " " + loggedinUserLastName, ModifiedDate = DateTime.UtcNow, IsActive = false, IsActiveApproved = true };
                using var connection = _context.CreateConnection();
                connection.Open();
                await connection.ExecuteAsync(deletequery, paramas);
                connection.Close();


                var query = "Select * from EmployeeSchedule where Id = @Id";
                using var __connection = _context.CreateConnection();
                __connection.Open();
                var empschduleData = await connection.QueryFirstOrDefaultAsync<EmployeeSchedule>(query, paramas);
                __connection.Close();

                await SendDeletionApprovalEmail(employee, empschduleData);


                return StatusCode(200, new
                {
                    StatusCode = 200,
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }

        [HttpGet("GetScheduleById")]
        public async Task<ActionResult> GetScheduleById(string Id)
        {
            try
            {

                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");

                var deletequery = @"Select * from EmployeeSchedule
                                   Where Id = @Id and IsActive = 1";
                var paramas = new { Id = Id };
                using var connection = _context.CreateConnection();
                connection.Open();
                var Schedule = await connection.QueryFirstOrDefaultAsync<EmployeeSchedule>(deletequery, paramas);
                connection.Close();

                return StatusCode(200, new
                {
                    StatusCode = 200,
                    Schedule = Schedule
                });
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }


        [HttpGet("GetScheduleEmployee")]
        public async Task<ActionResult> GetScheduleEmployee(string Id)
        {
            try
            {
                DataTableResponce dtr = new DataTableResponce();
                //connection.Close();

                var sql = @"SELECT
                        ES.Id
                            ,ES.EmployeeCode
                            ,ES.EmployeeName
                            ,ES.SiteId
                            ,ES.SiteName
                            ,ES.StartDate
                            ,ES.EndDate
                            ,ES.StartTime
                            ,ES.EndTime
                            ,ES.OnDays
                            ,ES.OffDays
                            ,ES.CreatedById
                            ,ES.CreatedBy
                            ,ES.CreatedDate
                            ,ES.ModifiedById
                            ,ES.ModifiedBy
                            ,ES.ModifiedDate
                            ,ES.IsActive
                            ,ES.IsActiveApproved
                            ,ES.EvenStartTime
                            ,ES.EvenEndTime
                            ,ES.Type
                            ,ES.WeekendDays
                             FROM dbo.EmployeeSchedule ES WHERE EmployeeCode @Id";
                using var _connection = _context.CreateConnection();
                var data = await _connection.QueryAsync<EmployeeSchedule>(sql, Id);
                var EmployeeScheduleList = data.ToList<EmployeeSchedule>();


                var obj = new Tuple<List<EmployeeSchedule>, int>(EmployeeScheduleList, EmployeeScheduleList.Count());
                dtr.iTotalRecords = obj.Item2;
                dtr.iTotalDisplayRecords = obj.Item2;
                dtr.aaData = obj.Item1;
                return Ok(dtr);

            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
                return StatusCode(500, new
                {
                    StatusCode = 500
                });
            }
        }

        private async Task SendDeletionEmail(EmployeeSchedule schedule)
        {
            try
            {
                // Get employee email
                var emailAdminQuery = @"SELECT E.FirstName,E.LastName,E.EMail FROM Employee E
                                        JOIN USERS U ON U.EmployeeCode = E.EmployeeCode
                                        JOIN Roles R ON R.RoleId = U.UserRoles  
                                        WHERE R.RoleName like '%Admin%' AND U.IsActive = 1 AND E.Status = 1";
                using var _connection = _context.CreateConnection();
                _connection.Open();
                var adminDetails = await _connection.QueryAsync<Employee>(emailAdminQuery, null);
                var adminslist = adminDetails.ToList<Employee>();
                _connection.Close();
                Dictionary<string, string> toEmails = new Dictionary<string, string>();

                foreach (var admin in adminslist)
                {
                    toEmails.Add(admin.FirstName + " " + admin.LastName, admin.Email);
                }
                if (adminslist != null)
                {
                    var subject = $"Schedule Deletion Request - Revital Health HRMS";
                    var body = $@"
                        <html>
                        <body>
                            <p>Dear All,</p></br>
                            <p>{schedule.ModifiedBy} has requested to delete the schedule of employee named {schedule.EmployeeName} with following details</p></br>
                            <ul>
                                <li>Site: {schedule.SiteName}</li>
                                <li>Start Date: {schedule.StartDate?.ToString("MMM dd, yyyy")}</li>
                                <li>End Date: {schedule.EndDate?.ToString("MMM dd, yyyy")}</li>
                                <li>Start Time: {schedule.StartTime}</li>
                                <li>End Time: {schedule.EndTime}</li>
                            </ul>
                            <p>Access the HRMS at : <a href='https://hrms.chestermerephysio.ca/' target='_blank'>hrms.chestermerephysio.ca</a> and Navigate to Manage Schedule to approve the deletion request.</p></br></br>
                            <p>Please access HR System at: <a href='https://hrms.chestermerephysio.ca/' target='_blank'>hrms.chestermerephysio.ca</a></p>
                            <p>Best regards,<br>Revital Health HR Management System</p><p><img src='cid:signatureImage' alt='Revital Health' style='height:60px; margin-top:10px;'/></p>
                        </body>
                        </html>";

                    await _email.SendEmailMultipleAsync(
                        from: "info@hrms.chestermerephysio.ca",
                        to: toEmails,
                        cc: null,
                        bcc: null,
                        subject: subject,
                        body: body,
                        AttachmentsPaths: null,
                        IsBodyHtml: true,
                        delimitter: ';'
                    );
                }
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
            }
        }

        private async Task SendDeletionApprovalEmail(Employee employee, EmployeeSchedule schedule)
        {
            try
            {

                if (employee != null)
                {
                    var subject = $"Schedule Deletion Request Approved - Revital Health HRMS";
                    var body = $@"
                        <html>
                        <body>
                            <p>Dear {employee.FirstName + " " + employee.LastName},</p></br>
                            <p>{schedule.ModifiedBy} has approved the request to delete the schedule of employee named {schedule.EmployeeName} with the following details, and it is deleted successfully from the system.</p></br>
                            <ul>
                                <li>Site: {schedule.SiteName}</li>
                                <li>Start Date: {schedule.StartDate?.ToString("MMM dd, yyyy")}</li>
                                <li>End Date: {schedule.EndDate?.ToString("MMM dd, yyyy")}</li>
                                <li>Start Time: {schedule.StartTime}</li>
                                <li>End Time: {schedule.EndTime}</li>
                            </ul>
                            <p>Please access HR System at: <a href='https://hrms.chestermerephysio.ca/' target='_blank'>hrms.chestermerephysio.ca</a></p>
                            <p>Best regards,<br>Revital Health HR Management System</p><p><img src='cid:signatureImage' alt='Revital Health' style='height:60px; margin-top:10px;'/></p>
                        </body>
                        </html>";

                    await _email.SendEmailAsync(
                        from: "info@hrms.chestermerephysio.ca",
                        to: employee.Email,
                        toname: employee.FirstName + " " + employee.LastName,
                        cc: null,
                        bcc: null,
                        subject: subject,
                        body: body,
                        AttachmentsPaths: null,
                        IsBodyHtml: true,
                        delimitter: ';'
                    );
                }
            }
            catch (Exception ex)
            {
                ExceptionLogger.LogException(ex);
            }
        }

    }
}
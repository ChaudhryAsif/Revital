using Newtonsoft.Json;
using System.Globalization;

namespace HrManagement.Models
{
    public class EmployeeSchedule
    {
        [JsonProperty("id")]
        public int? Id { get; set; }

        [JsonProperty("employeeCode")]
        public int? EmployeeCode { get; set; }

        [JsonProperty("employeeName")]
        public string? EmployeeName { get; set; }

        [JsonProperty("siteId")]
        public int? SiteId { get; set; }

        [JsonProperty("siteName")]
        public string? SiteName { get; set; }

        [JsonProperty("startDate")]
        public DateTime? StartDate { get; set; }

        [JsonProperty("endDate")]
        public DateTime? EndDate { get; set; }

        [JsonProperty("startTime")]
        public string? StartTime { get; set; }

        [JsonProperty("endTime")]
        public string? EndTime { get; set; }
        [JsonProperty("weekendStartTime")]
        public string? WeekendStartTime { get; set; }

        [JsonProperty("weekendEndTime")]
        public string? WeekendEndTime { get; set; }
        [JsonProperty("onDays")]
        public string? OnDays { get; set; }

        [JsonProperty("offDays")]
        public string? OffDays { get; set; }

        //

        [JsonProperty("weekendOnDays")]
        public string? WeekendOnDays { get; set; }

        [JsonProperty("weekendOffDays")]
        public string? WeekendOffDays { get; set; }

        [JsonProperty("weekendDaysList")]
        public List<string>? WeekendDaysList { get; set; }
   
        [JsonProperty("weekendDays")]
        public string? WeekendDays { get; set; }

        //Additional
        [JsonProperty("additionalDaysList")]
        public List<string>? AdditionalDaysList { get; set; }
       
        [JsonProperty("additionalDays")]
        public string? AdditionalDays { get; set; }

        [JsonProperty("additionalOnDays")]
        public string? AdditionalOnDays { get; set; }

        [JsonProperty("additionalOffDays")]
        public string? AdditionalOffDays { get; set; }
        [JsonProperty("additionalStartTime")]
        public string? AdditionalStartTime { get; set; }
        [JsonProperty("additionalEndTime")]
        public string? AdditionalEndTime { get; set; }

        [JsonProperty("isAdditional")]
        public bool IsAdditional { get; set; } = false;

        [JsonProperty("createdById")]
        public int? CreatedById { get; set; }

        [JsonProperty("createdBy")]
        public string? CreatedBy { get; set; }

        [JsonProperty("createdDate")]
        public DateTime? CreatedDate { get; set; }

        [JsonProperty("modifiedById")]
        public int? ModifiedById { get; set; }

        [JsonProperty("modifiedBy")]
        public string? ModifiedBy { get; set; }
        [JsonProperty("monthDays")]
        public string? MonthDays { get; set; }

        [JsonProperty("modifiedDate")]
        public DateTime? ModifiedDate { get; set; }

        [JsonProperty("isActive")]
        public bool IsActive { get; set; } = true;

        [JsonProperty("isActiveApproved")]
        public bool IsActiveApproved { get; set; } = true;

        [JsonProperty("type")]
        public int? Type { get; set; }
        [JsonProperty("isWeekend")]
        public bool IsWeekend { get; set; }
        //Site
        [JsonProperty("siteOnDays")]
        public List<string>? SiteOnDays { get; set; }
        [JsonProperty("siteOffDays")]
        public List<string>? SiteOffDays { get; set; }
        [JsonProperty("employeeHoursJson")]
        public string? EmployeeHoursJson { get; set; }

    }
    public class EmployeeScheduleRoster
    {
        [JsonProperty("id")]
        public int? Id { get; set; }

        [JsonProperty("rosterId")]
        public string? RosterId { get; set; }

        [JsonProperty("employeeCode")]
        public int? EmployeeCode { get; set; }

        [JsonProperty("employeeName")]
        public string? EmployeeName { get; set; }

        [JsonProperty("siteId")]
        public int? SiteId { get; set; }

        [JsonProperty("siteName")]
        public string? SiteName { get; set; }

        [JsonProperty("startDate")]
        public DateTime? StartDate { get; set; }

        [JsonProperty("endDate")]
        public DateTime? EndDate { get; set; }

        [JsonProperty("createdById")]
        public int? CreatedById { get; set; }

        [JsonProperty("createdBy")]
        public string? CreatedBy { get; set; }

        [JsonProperty("createdDate")]
        public DateTime? CreatedDate { get; set; }

        [JsonProperty("modifiedById")]
        public int? ModifiedById { get; set; }

        [JsonProperty("modifiedBy")]
        public string? ModifiedBy { get; set; }

        [JsonProperty("modifiedDate")]
        public DateTime? ModifiedDate { get; set; }

        [JsonProperty("isActive")]
        public bool IsActive { get; set; } = true;
        [JsonProperty("type")]
        public int? Type { get; set; }
        [JsonProperty("weekendDays")]
        public string? WeekendDays { get; set; }

        [JsonProperty("weekendStartTime")]
        public string? WeekendStartTime { get; set; }
        [JsonProperty("weekendEndTime")]
        public string? WeekendEndTime { get; set; }
        [JsonProperty("weekendOnDays")]
        public string? WeekendOnDays { get; set; }
        [JsonProperty("weekendOffDays")]
        public string? WeekendOffDays { get; set; }
        [JsonProperty("OffDays")]
        public string? OffDays { get; set; }
        [JsonProperty("onDays")]
        public string? OnDays { get; set; }

        //Aditional days

        [JsonProperty("isAdditionalDay")]
        public bool? IsAdditionalDay { get; set; }

        [JsonProperty("additionalDays")]
        public string? AdditionalDays { get; set; }

        [JsonProperty("additionalOnDays")]
        public string? AdditionalOnDays { get; set; }

        [JsonProperty("additionalOffDays")]
        public string? AdditionalOffDays { get; set; }
        [JsonProperty("additionalStartTime")]
        public string? AdditionalStartTime { get; set; }
        [JsonProperty("additionalEndTime")]
        public string? AdditionalEndTime { get; set; }

        //

        [JsonProperty("dayName")]
        public string? DayName { get; set; }
        [JsonProperty("startTime")]
        public string? StartTime { get; set; }
        
        [JsonProperty("endTime")]
        public string? EndTime { get; set; }
        [JsonProperty("employeeHoursJson")]
        public string? EmployeeHoursJson { get; set; }

    }

    public class ScheduleFilters
    {

        [JsonProperty("employeeCode")]
        public int? EmployeeCode { get; set; }

        [JsonProperty("startDate")]
        public DateTime? StartDate { get; set; }

        [JsonProperty("endDate")]
        public DateTime? EndDate { get; set; }

        [JsonProperty("siteId")]
        public int? SiteId { get; set; }

    }

    public class ManageScheduleFilters :FilterBase
    {

        [JsonProperty("employeeCode")]
        public List<int>? EmployeeCode { get; set; }

        [JsonProperty("siteId ")]
        public List<int>? SiteId { get; set; }

        [JsonProperty("startDate")]
        public DateTime? StartDate { get; set; }

        [JsonProperty("endDate")]
        public DateTime? EndDate { get; set; }
    }


    public class ScheduleRequest
    {
        public int? Id { get; set; }
        public int? EmployeeCode { get; set; }
        public string? EmployeeName { get; set; }
        public int? SiteId { get; set; }
        public string? SiteName { get; set; }
        public DateTime? StartDate { get; set; }
        public DateTime? EndDate { get; set; }

        // Odd week settings
        public bool UseAlternateWeeks { get; set; }

        // Odd/Even week fields
        public string? OddDays { get; set; }
        public string? OddStartTime { get; set; }
        public string? OddEndTime { get; set; }
        public string? EvenDays { get; set; }
        public string? EvenStartTime { get; set; }
        public string? EvenEndTime { get; set; }

        // Whole month fields
        public string? MonthDays { get; set; }
        public string? StartTime { get; set; }
        public string? EndTime { get; set; }


    }
    public class Range
    {
        public bool assigned { get; set; }
    }
}

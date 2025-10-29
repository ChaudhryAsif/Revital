namespace HrManagement.Models
{
    public class UserModuleNotification
    {
        public int? Id { get; set; }
        public int? EmployeeId { get; set; }
        public int? ModuleId { get; set; }
        public bool? IsEmail { get; set; }
        public bool? IsInApp { get; set; }

        public int? CreatedById { get; set; }
        public string? CreatedBy { get; set; }
        public DateTime? CreatedDate { get; set; }
        public int? ModifiedById { get; set; }
        public string? ModifiedBy { get; set; }
        public DateTime? ModifiedDate { get; set; }
        public bool? IsActive { get; set; }
        public bool? IsActiveApproved { get; set; }
    }

}

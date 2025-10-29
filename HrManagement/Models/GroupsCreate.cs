namespace HrManagement.Models
{
    public class GroupsCreate
    {
        public int? GroupId { get; set; }
        public int? FileId { get; set; }
        public string? GroupName { get; set; }
        public string? GroupDescription { get; set; }
        public string? AvatarUrl { get; set; }
        public string? VisibleTo { get; set; }
        // JSON columns
        public string? Departments { get; set; }
        public string? DepartmentsSubCategories { get; set; }
        public string? Employees { get; set; }
        public string? Sites { get; set; }
        public int? CreatedById { get; set; }
        public string? CreatedBy { get; set; }
        public int? ModifiedById { get; set; }
        public string? ModifiedBy { get; set; }
    }
}

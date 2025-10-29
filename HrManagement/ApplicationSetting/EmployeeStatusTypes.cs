namespace HrManagement.ApplicationSetting
{
    public static class EmployeeStatusTypes
    {
        public const string Employed = "Employed";
        public const string Fired = "Fired";
        public const string NotEmployed = "Not Employed";
        public const string PracticumStudents = "Practicum Students";
        public const string Contractor = "Contractor";
        public const string SelfEmployed = "Self Employed";

        public static List<string> All => new()
    {
        Employed,
        Fired,
        NotEmployed,
        PracticumStudents,
        Contractor,
        SelfEmployed
    };
    }

}

using Microsoft.AspNetCore.Mvc;

namespace HrManagement.Controllers
{
    public class TemplateController : Controller
    {
        public IActionResult Index()
        {
            return View();
        }

        public IActionResult Designer(int? id)
        {
            return View();
        }

        public IActionResult Preview(int id)
        {
            return View();
        }
    }
}

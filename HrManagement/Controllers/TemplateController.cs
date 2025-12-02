using Microsoft.AspNetCore.Mvc;
using HrManagement.Data;
using HrManagement.Models;
using Dapper;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;

namespace HrManagement.Controllers
{
    //[Authorize]
    public class TemplateController : Controller
    {
        private readonly DataContext _context;

        public TemplateController(DataContext context)
        {
            _context = context;
        }

        // GET: /Template/Index - List all templates
        // Replace your existing Index method with this:
        public async Task<IActionResult> Index()
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = @"
                SELECT 
                    Id,
                    Name,
                    Description,
                    CreatedDate,
                    ModifiedDate,
                    IsPublished
                FROM Templates
                WHERE IsActive = 1
                ORDER BY CreatedDate DESC";

                    var templates = await connection.QueryAsync<TemplateViewModel>(query);

                    // Calculate PageCount for each template
                    foreach (var template in templates)
                    {
                        // Count pages from JsonData
                        var countQuery = "SELECT JsonData FROM Templates WHERE Id = @Id";
                        var jsonData = await connection.QueryFirstOrDefaultAsync<string>(countQuery, new { Id = template.Id });

                        if (!string.IsNullOrEmpty(jsonData))
                        {
                            try
                            {
                                var pages = JsonSerializer.Deserialize<List<TemplatePage>>(jsonData);
                                template.PageCount = pages?.Count ?? 0;
                            }
                            catch
                            {
                                template.PageCount = 0;
                            }
                        }
                        else
                        {
                            template.PageCount = 0;
                        }
                    }

                    return View(templates.ToList());
                }
            }
            catch (Exception ex)
            {
                // Log the error
                Console.WriteLine($"Error loading templates: {ex.Message}");

                // Return empty list on error
                return View(new List<TemplateViewModel>());
            }
        }


        public IActionResult Designer(int? id)
        {
            return View();
        }

        public IActionResult Preview(int id)
        {
            return View();
        }

        // API endpoint to save template
        [HttpPost]
        [Route("api/template/save")]
        public async Task<IActionResult> SaveTemplate([FromBody] TemplateData templateData)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                //var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                //var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                //var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

                if (templateData == null || templateData.Pages == null || !templateData.Pages.Any())
                {
                    return BadRequest(new { 
                        StatusCode = 400, 
                        Message = "Invalid template data" 
                    });
                }

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Generate HTML content from pages
                    var htmlContent = GenerateHtmlFromPages(templateData.Pages);
                    
                    // Serialize template data to JSON
                    var jsonData = JsonSerializer.Serialize(templateData.Pages);

                    int templateId;

                    if (templateData.Id.HasValue && templateData.Id.Value > 0)
                    {
                        // Update existing template
                        var updateQuery = @"
                            UPDATE Templates 
                            SET 
                                Name = @Name,
                                Description = @Description,
                                HtmlContent = @HtmlContent,
                                JsonData = @JsonData,
                                ModifiedById = @ModifiedById,
                                ModifiedBy = @ModifiedBy,
                                ModifiedDate = @ModifiedDate
                            WHERE Id = @Id AND IsActive = 1";

                        await connection.ExecuteAsync(updateQuery, new
                        {
                            Id = templateData.Id.Value,
                            Name = templateData.Name ?? "Untitled Template",
                            Description = templateData.Description,
                            HtmlContent = htmlContent,
                            JsonData = jsonData,
                            ModifiedById = loggedinUserId,
                            ModifiedBy = loggedinUserId,
                            ModifiedDate = DateTime.Now
                        });

                        templateId = templateData.Id.Value;
                    }
                    else
                    {
                        // Insert new template
                        var insertQuery = @"
                            INSERT INTO Templates 
                            (Name, Description, HtmlContent, JsonData, CreatedById, CreatedBy, CreatedDate, IsActive, IsPublished)
                            VALUES 
                            (@Name, @Description, @HtmlContent, @JsonData, @CreatedById, @CreatedBy, @CreatedDate, @IsActive, @IsPublished);
                            SELECT CAST(SCOPE_IDENTITY() as int);";

                        templateId = await connection.ExecuteScalarAsync<int>(insertQuery, new
                        {
                            Name = templateData.Name ?? "Untitled Template",
                            Description = templateData.Description,
                            HtmlContent = htmlContent,
                            JsonData = jsonData,
                            CreatedById = loggedinUserId,
                            CreatedBy = loggedinUserId,
                            CreatedDate = DateTime.Now,
                            IsActive = true,
                            IsPublished = false
                        });
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Template saved successfully",
                        TemplateId = templateId
                    });
                }
            }
            catch (Exception ex)
            {
                // Log exception here
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while saving the template",
                    Error = ex.Message
                });
            }
        }

        // API endpoint to load template
        [HttpGet]
        [Route("api/template/load/{id}")]
        public async Task<IActionResult> LoadTemplate(int id)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = "SELECT * FROM Templates WHERE Id = @Id AND IsActive = 1";
                    var template = await connection.QueryFirstOrDefaultAsync<Template>(query, new { Id = id });

                    if (template == null)
                    {
                        return NotFound(new { 
                            StatusCode = 404, 
                            Message = "Template not found" 
                        });
                    }

                    // Deserialize JSON data back to Pages
                    List<TemplatePage> pages = null;
                    if (!string.IsNullOrEmpty(template.JsonData))
                    {
                        pages = JsonSerializer.Deserialize<List<TemplatePage>>(template.JsonData);
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Template = new
                        {
                            template.Id,
                            template.Name,
                            template.Description,
                            Pages = pages,
                            template.HtmlContent,
                            template.IsPublished
                        }
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while loading the template",
                    Error = ex.Message
                });
            }
        }

        // API endpoint to publish template
        [HttpPost]
        [Route("api/template/publish/{id}")]
        public async Task<IActionResult> PublishTemplate(int id)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = @"
                        UPDATE Templates 
                        SET IsPublished = 1, 
                            ModifiedDate = @ModifiedDate 
                        WHERE Id = @Id AND IsActive = 1";

                    var rowsAffected = await connection.ExecuteAsync(query, new
                    {
                        Id = id,
                        ModifiedDate = DateTime.Now
                    });

                    if (rowsAffected == 0)
                    {
                        return NotFound(new { 
                            StatusCode = 404, 
                            Message = "Template not found" 
                        });
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Template published successfully"
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while publishing the template",
                    Error = ex.Message
                });
            }
        }

        // Add these new API endpoints to your existing TemplateController class

        [HttpDelete]
        [Route("api/template/delete/{id}")]
        public async Task<IActionResult> DeleteTemplate(int id)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Soft delete (set IsActive = 0)
                    var query = @"
                UPDATE Templates 
                SET 
                    IsActive = 0,
                    ModifiedById = @ModifiedById,
                    ModifiedBy = @ModifiedBy,
                    ModifiedDate = @ModifiedDate
                WHERE Id = @Id AND IsActive = 1";

                    var rowsAffected = await connection.ExecuteAsync(query, new
                    {
                        Id = id,
                        ModifiedById = loggedinUserId,
                        ModifiedBy = loggedinUserId,
                        ModifiedDate = DateTime.Now
                    });

                    if (rowsAffected == 0)
                    {
                        return NotFound(new { StatusCode = 404, Message = "Template not found" });
                    }

                    return Ok(new { StatusCode = 200, Message = "Template deleted successfully" });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while deleting the template",
                    Error = ex.Message
                });
            }
        }

        [HttpPost]
        [Route("api/template/duplicate/{id}")]
        public async Task<IActionResult> DuplicateTemplate(int id)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Get the original template
                    var selectQuery = "SELECT * FROM Templates WHERE Id = @Id AND IsActive = 1";
                    var original = await connection.QueryFirstOrDefaultAsync<Template>(selectQuery, new { Id = id });

                    if (original == null)
                    {
                        return NotFound(new { StatusCode = 404, Message = "Template not found" });
                    }

                    // Insert duplicate
                    var insertQuery = @"
                INSERT INTO Templates 
                (Name, Description, HtmlContent, JsonData, CreatedById, CreatedBy, CreatedDate, IsActive, IsPublished)
                VALUES 
                (@Name, @Description, @HtmlContent, @JsonData, @CreatedById, @CreatedBy, @CreatedDate, @IsActive, @IsPublished);
                SELECT CAST(SCOPE_IDENTITY() as int);";

                    var newTemplateId = await connection.ExecuteScalarAsync<int>(insertQuery, new
                    {
                        Name = $"{original.Name} (Copy)",
                        Description = original.Description,
                        HtmlContent = original.HtmlContent,
                        JsonData = original.JsonData,
                        CreatedById = loggedinUserId,
                        CreatedBy = loggedinUserId,
                        CreatedDate = DateTime.Now,
                        IsActive = true,
                        IsPublished = false
                    });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Template duplicated successfully",
                        TemplateId = newTemplateId
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while duplicating the template",
                    Error = ex.Message
                });
            }
        }

        private string GenerateHtmlFromPages(List<TemplatePage> pages)
        {
            var htmlBuilder = new System.Text.StringBuilder();
            
            htmlBuilder.AppendLine("<!DOCTYPE html>");
            htmlBuilder.AppendLine("<html lang='en'>");
            htmlBuilder.AppendLine("<head>");
            htmlBuilder.AppendLine("<meta charset='UTF-8'>");
            htmlBuilder.AppendLine("<meta name='viewport' content='width=device-width, initial-scale=1.0'>");
            htmlBuilder.AppendLine("<title>Template Document</title>");
            htmlBuilder.AppendLine("<style>");
            htmlBuilder.AppendLine("body { font-family: 'Open Sans', Arial, sans-serif; margin: 0; padding: 0; }");
            htmlBuilder.AppendLine(".page-container { background: #fff; padding: 60px; margin: 20px auto; max-width: 900px; min-height: 1100px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }");
            htmlBuilder.AppendLine("</style>");
            htmlBuilder.AppendLine("</head>");
            htmlBuilder.AppendLine("<body>");

// pages.OrderBy(p => p.PageNumber)
            foreach (var page in pages)
            {
                htmlBuilder.AppendLine($"<div class='page-container' data-page='{page.PageNumber}'>");
                
                foreach (var element in page.Elements)
                {
                    htmlBuilder.AppendLine(element.Content);
                }
                
                htmlBuilder.AppendLine("</div>");
            }

            htmlBuilder.AppendLine("</body>");
            htmlBuilder.AppendLine("</html>");

            return htmlBuilder.ToString();
        }
    }
}

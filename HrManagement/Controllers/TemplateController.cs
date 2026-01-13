using Dapper;
using HrManagement.Data;
using HrManagement.Models;
using HrManagement.Services;
using Microsoft.AspNetCore.Mvc;
using System.Text;
using System.Text.Json;

namespace HrManagement.Controllers
{
    //[Authorize]
    public class TemplateController : Controller
    {
        private readonly DataContext _context;
        private readonly IEmailService _emailService;

        public TemplateController(DataContext context, IEmailService emailService)
        {
            _context = context;
            _emailService = emailService;
        }

        // GET: /Template/Index - List all templates
        // Replace your existing Index method with this:
        // Update your Index method (around line 25) to include HasSignatures flag:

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
                                        IsPublished,
                                        Status,
                                        CompletedDate
                                    FROM Templates
                                    WHERE IsActive = 1
                                    ORDER BY CreatedDate DESC";

                    var templates = (await connection.QueryAsync<TemplateViewModel>(query)).ToList();

                    // Calculate PageCount, load recipients, and check for signatures
                    foreach (var template in templates)
                    {
                        // Set default status if null
                        if (string.IsNullOrEmpty(template.Status))
                        {
                            template.Status = "Draft";
                        }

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

                        // Load recipients for this template
                        var recipientsQuery = @"
                                                SELECT 
                                                    Id,
                                                    RecipientName AS Name,
                                                    RecipientEmail AS Email,
                                                    Status,
                                                    IsPrimary,
                                                    SigningOrder
                                                FROM TemplateRecipients
                                                WHERE TemplateId = @TemplateId AND IsActive = 1
                                                ORDER BY SigningOrder";

                        var recipients = await connection.QueryAsync<RecipientSummary>(recipientsQuery, new { TemplateId = template.Id });

                        // Generate initials for each recipient
                        foreach (var recipient in recipients)
                        {
                            var nameParts = recipient.Name?.Split(' ') ?? new[] { "U" };
                            recipient.Initials = string.Join("", nameParts.Select(n => n.FirstOrDefault())).ToUpper();
                            if (recipient.Initials.Length > 2)
                                recipient.Initials = recipient.Initials.Substring(0, 2);
                        }

                        template.Recipients = recipients.ToList();

                        // Check if template has any signatures or text field responses
                        var hasSignaturesQuery = @"
                                                    SELECT CASE 
                                                        WHEN EXISTS (SELECT 1 FROM SignatureFields WHERE TemplateId = @TemplateId AND IsActive = 1)
                                                             OR EXISTS (SELECT 1 FROM TextFieldResponses WHERE TemplateId = @TemplateId AND IsActive = 1)
                                                        THEN 1 
                                                        ELSE 0 
                                                    END";

                        template.HasSignatures = await connection.QueryFirstOrDefaultAsync<bool>(
                            hasSignaturesQuery, new { TemplateId = template.Id });

                        // ✅ NEW: Determine status based on recipients if not explicitly set
                        if (template.Status == "Draft" && template.Recipients.Any())
                        {
                            var allCompleted = template.Recipients.All(r => r.Status == "Completed");
                            var anyInProgress = template.Recipients.Any(r => r.Status == "Viewed" || r.Status == "Completed");

                            if (allCompleted)
                            {
                                template.Status = "Completed";
                            }
                            else if (anyInProgress)
                            {
                                template.Status = "WaitingForOthers";
                            }
                        }
                    }

                    return View(templates);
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
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

                if (templateData == null || templateData.Pages == null || !templateData.Pages.Any())
                {
                    return BadRequest(new
                    {
                        StatusCode = 400,
                        Message = "Invalid template data"
                    });
                }

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // ✅ CRITICAL FIX: Generate HTML with custom values properly included
                    var htmlContent = GenerateHtmlFromPagesWithCustomValues(templateData.Pages);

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
                            ModifiedBy = fullName,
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
                            CreatedBy = fullName,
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
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while saving the template",
                    Error = ex.Message
                });
            }
        }

        // Update the LoadTemplate method (around line 150) to include IsTemplateEnabled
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
                        return NotFound(new
                        {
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
                            template.IsPublished,
                            template.IsTemplateEnabled // ✅ NEW: Include IsTemplateEnabled flag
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
                        return NotFound(new
                        {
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

        [HttpPost]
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
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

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

                    // ✅ Clean JSON data - Reset fillable fields to defaults
                    string cleanedJsonData = null;
                    if (!string.IsNullOrEmpty(original.JsonData))
                    {
                        try
                        {
                            var pages = JsonSerializer.Deserialize<List<TemplatePage>>(original.JsonData);

                            foreach (var page in pages)
                            {
                                foreach (var element in page.Elements)
                                {
                                    // Clear signer properties for fillable fields
                                    if (element.Type == "signature" ||
                                        element.Type == "text-field" ||
                                        element.Type == "date" ||
                                        element.Type == "initials" ||
                                        element.Type == "checkbox")
                                    {
                                        // ✅ STEP 1: Remove signer properties
                                        if (element.Properties != null)
                                        {
                                            element.Properties.Remove("signer");
                                            element.Properties.Remove("signerName");
                                            element.Properties.Remove("recipientEmail");
                                            element.Properties.Remove("showName");
                                        }

                                        // ✅ STEP 2: Reset Content to default placeholder
                                        switch (element.Type)
                                        {
                                            case "signature":
                                                element.Content = @"<div class=""element-content"" style=""cursor: move; flex: 1; display: flex; flex-direction: column; padding: 0; box-sizing: border-box; min-height: 0;"">
    <label class=""signature-label"" style=""display: block; margin: 0; padding: 4px 8px 2px 8px; font-weight: 500; color: #374151; font-size: 9px; cursor: move; line-height: 1; flex-shrink: 0; box-sizing: border-box;"">Contact</label>
    <div class=""signature-field"" style=""flex: 1 1 auto; padding: 8px 12px; border: 2px dashed #ef4444; border-radius: 4px; text-align: center; background: #fef2f2; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: move; box-sizing: border-box; overflow: hidden; min-height: 0; margin: 0 8px 4px 8px;"">
        <i class=""fas fa-signature"" style=""font-size: 14px; color: #ef4444; margin-bottom: 2px;""></i>
        <p class=""signature-placeholder"" style=""color: #ef4444; font-weight: 500; margin: 0; font-size: 9px;"">Signature</p>
    </div>
</div>";
                                                break;

                                            case "text-field":
                                                element.Content = @"<div class=""textfield-placeholder"">
    <i class=""fas fa-font""></i>
    <span class=""textfield-label"">Text Field</span>
</div>";
                                                break;

                                            case "date":
                                                element.Content = @"<div class=""date-placeholder"">
    <i class=""fas fa-calendar""></i>
    <span class=""date-label"">Date</span>
</div>";
                                                break;

                                            case "initials":
                                                element.Content = @"<div class=""initials-placeholder"">
    <i class=""fas fa-pen-nib""></i>
    <span class=""initials-label"">Initials</span>
</div>";
                                                break;

                                            case "checkbox":
                                                element.Content = @"<div class=""checkbox-placeholder"">
    <i class=""fas fa-check-square""></i>
    <span class=""checkbox-label"">Checkbox</span>
</div>";
                                                break;
                                        }

                                        Console.WriteLine($"✅ Reset {element.Type} to default - {element.Id}");
                                    }
                                }
                            }

                            cleanedJsonData = JsonSerializer.Serialize(pages);
                            Console.WriteLine("✅ JSON data cleaned - all fields reset to defaults");
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"❌ Error cleaning JSON data: {ex.Message}");
                            cleanedJsonData = original.JsonData;
                        }
                    }

                    // ✅ Regenerate HTML from cleaned JSON
                    string cleanedHtmlContent = null;
                    if (!string.IsNullOrEmpty(cleanedJsonData))
                    {
                        try
                        {
                            var cleanedPages = JsonSerializer.Deserialize<List<TemplatePage>>(cleanedJsonData);
                            cleanedHtmlContent = GenerateHtmlFromPagesWithCustomValues(cleanedPages);
                            Console.WriteLine("✅ HTML regenerated from cleaned JSON");
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"❌ HTML generation error: {ex.Message}");
                            cleanedHtmlContent = original.HtmlContent;
                        }
                    }
                    else
                    {
                        cleanedHtmlContent = original.HtmlContent;
                    }

                    // Insert duplicate with cleaned data
                    var insertQuery = @"
                INSERT INTO Templates 
                (Name, Description, HtmlContent, JsonData, CreatedById, CreatedBy, CreatedDate, IsActive, IsPublished, IsTemplateEnabled)
                VALUES 
                (@Name, @Description, @HtmlContent, @JsonData, @CreatedById, @CreatedBy, @CreatedDate, @IsActive, @IsPublished, @IsTemplateEnabled);
                SELECT CAST(SCOPE_IDENTITY() as int);";

                    var newTemplateId = await connection.ExecuteScalarAsync<int>(insertQuery, new
                    {
                        Name = $"{original.Name} (Copy)",
                        Description = original.Description,
                        HtmlContent = cleanedHtmlContent,
                        JsonData = cleanedJsonData,
                        CreatedById = loggedinUserId,
                        CreatedBy = fullName,
                        CreatedDate = DateTime.Now,
                        IsActive = true,
                        IsPublished = false,
                        IsTemplateEnabled = false
                    });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Template duplicated successfully. All fields reset to defaults.",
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

        // Add these methods to your existing TemplateController class

        // Update this method in TemplateController.cs around line 450
        [HttpGet]
        [Route("api/template/{templateId}/recipients")]
        public async Task<IActionResult> GetRecipients(int templateId)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = @"
                SELECT 
                    Id,
                    RecipientName AS Name,
                    RecipientEmail AS Email,
                    SigningOrder,
                    Status,
                    IsPrimary,
                    ViewedDate,
                    SignedDate
                FROM TemplateRecipients
                WHERE TemplateId = @TemplateId AND IsActive = 1
                ORDER BY SigningOrder";

                    var recipients = await connection.QueryAsync<RecipientViewModel>(query, new { TemplateId = templateId });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Recipients = recipients.ToList()
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while retrieving recipients",
                    Error = ex.Message
                });
            }
        }

        // Add or update recipients for a template
        [HttpPost]
        [Route("api/template/recipients/save")]
        public async Task<IActionResult> SaveRecipients([FromBody] AddRecipientsRequest request)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();
                    using (var transaction = connection.BeginTransaction())
                    {
                        try
                        {
                            // Delete existing recipients for this template
                            var deleteQuery = @"
                        UPDATE TemplateRecipients 
                        SET IsActive = 0, 
                            ModifiedById = @ModifiedById,
                            ModifiedBy = @ModifiedBy,
                            ModifiedDate = @ModifiedDate
                        WHERE TemplateId = @TemplateId";

                            await connection.ExecuteAsync(deleteQuery, new
                            {
                                TemplateId = request.TemplateId,
                                ModifiedById = loggedinUserId,
                                ModifiedBy = fullName,
                                ModifiedDate = DateTime.Now
                            }, transaction);

                            // Insert new recipients
                            var insertQuery = @"
    INSERT INTO TemplateRecipients 
    (TemplateId, RecipientName, RecipientEmail, SigningOrder, Status, IsPrimary,
     CreatedById, CreatedBy, CreatedDate, IsActive)
    VALUES 
    (@TemplateId, @Name, @Email, @SigningOrder, 'Pending', @IsPrimary,
     @CreatedById, @CreatedBy, @CreatedDate, 1)";

                            foreach (var recipient in request.Recipients)
                            {
                                await connection.ExecuteAsync(insertQuery, new
                                {
                                    TemplateId = request.TemplateId,
                                    Name = recipient.Name,
                                    Email = recipient.Email,
                                    SigningOrder = recipient.SigningOrder,
                                    IsPrimary = recipient.IsPrimary,  // ✅ NEW: Save IsPrimary flag
                                    CreatedById = loggedinUserId,
                                    CreatedBy = fullName,
                                    CreatedDate = DateTime.Now
                                }, transaction);
                            }

                            transaction.Commit();

                            return Ok(new
                            {
                                StatusCode = 200,
                                Message = "Recipients saved successfully"
                            });
                        }
                        catch
                        {
                            transaction.Rollback();
                            throw;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while saving recipients",
                    Error = ex.Message
                });
            }
        }

        // Start signature workflow - Send email to first recipient
        [HttpPost]
        [Route("api/template/{templateId}/start-workflow")]
        public async Task<IActionResult> StartSignatureWorkflow(int templateId)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // ✅ ADD THIS: Update template to published status
                    var publishTemplateQuery = @"
                UPDATE Templates 
                SET IsPublished = 1, 
                    ModifiedDate = @ModifiedDate 
                WHERE Id = @TemplateId AND IsActive = 1";

                    await connection.ExecuteAsync(publishTemplateQuery, new
                    {
                        TemplateId = templateId,
                        ModifiedDate = DateTime.Now
                    });

                    // Get template info
                    var templateQuery = "SELECT Name FROM Templates WHERE Id = @TemplateId AND IsActive = 1";
                    var templateName = await connection.QueryFirstOrDefaultAsync<string>(templateQuery, new { TemplateId = templateId });

                    // Get first recipient
                    var recipientQuery = @"
                        SELECT TOP 1 
                            Id,
                            RecipientName AS Name,
                            RecipientEmail AS Email,
                            SigningOrder
                        FROM TemplateRecipients
                        WHERE TemplateId = @TemplateId AND IsActive = 1
                        ORDER BY SigningOrder";

                    var firstRecipient = await connection.QueryFirstOrDefaultAsync<RecipientViewModel>(
                        recipientQuery, new { TemplateId = templateId });

                    if (firstRecipient == null)
                    {
                        return BadRequest(new
                        {
                            StatusCode = 400,
                            Message = "No recipients found for this template"
                        });
                    }

                    // Check if workflow already exists
                    var workflowCheckQuery = @"
                        SELECT Id FROM TemplateSignatureWorkflow 
                        WHERE TemplateId = @TemplateId AND IsActive = 1";

                    var existingWorkflow = await connection.QueryFirstOrDefaultAsync<int?>(
                        workflowCheckQuery, new { TemplateId = templateId });

                    if (existingWorkflow == null)
                    {
                        // Create new workflow
                        var createWorkflowQuery = @"
                            INSERT INTO TemplateSignatureWorkflow 
                            (TemplateId, CurrentRecipientOrder, WorkflowStatus, StartedDate, IsActive)
                            VALUES 
                            (@TemplateId, 1, 'In Progress', @StartedDate, 1)";

                        await connection.ExecuteAsync(createWorkflowQuery, new
                        {
                            TemplateId = templateId,
                            StartedDate = DateTime.Now
                        });
                    }
                    else
                    {
                        // Update existing workflow
                        var updateWorkflowQuery = @"
                            UPDATE TemplateSignatureWorkflow 
                            SET CurrentRecipientOrder = 1,
                                WorkflowStatus = 'In Progress',
                                StartedDate = @StartedDate,
                                ModifiedDate = @ModifiedDate
                            WHERE TemplateId = @TemplateId AND IsActive = 1";

                        await connection.ExecuteAsync(updateWorkflowQuery, new
                        {
                            TemplateId = templateId,
                            StartedDate = DateTime.Now,
                            ModifiedDate = DateTime.Now
                        });
                    }

                    // ✅ SEND EMAIL TO FIRST RECIPIENT
                    var emailSent = await _emailService.SendSignatureRequestEmailAsync(
                        templateId,
                        firstRecipient.Name,
                        firstRecipient.Email,
                        templateName ?? "Untitled Document"
                    );

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = emailSent
                            ? $"Template published and signature workflow started. Email sent to {firstRecipient.Name}"
                            : $"Template published and signature workflow started. Failed to send email to {firstRecipient.Name}",
                        CurrentRecipient = firstRecipient,
                        EmailSent = emailSent
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while starting the workflow",
                    Error = ex.Message
                });
            }
        }

        // Complete signature and move to next recipient
        [HttpPost]
        [Route("api/template/{templateId}/complete-signature/{recipientId}")]
        public async Task<IActionResult> CompleteSignature(int templateId, int recipientId)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Get template info
                    var templateQuery = "SELECT Name FROM Templates WHERE Id = @TemplateId AND IsActive = 1";
                    var templateName = await connection.QueryFirstOrDefaultAsync<string>(templateQuery, new { TemplateId = templateId });

                    // Mark current recipient as completed
                    var updateRecipientQuery = @"
                        UPDATE TemplateRecipients 
                        SET Status = 'Completed',
                            SignedDate = @SignedDate,
                            ModifiedDate = @ModifiedDate
                        WHERE Id = @RecipientId AND TemplateId = @TemplateId";

                    await connection.ExecuteAsync(updateRecipientQuery, new
                    {
                        RecipientId = recipientId,
                        TemplateId = templateId,
                        SignedDate = DateTime.Now,
                        ModifiedDate = DateTime.Now
                    });

                    // Get next recipient
                    var nextRecipientQuery = @"
                        SELECT TOP 1 
                            Id,
                            RecipientName AS Name,
                            RecipientEmail AS Email,
                            SigningOrder
                        FROM TemplateRecipients
                        WHERE TemplateId = @TemplateId 
                            AND IsActive = 1 
                            AND Status = 'Pending'
                        ORDER BY SigningOrder";

                    var nextRecipient = await connection.QueryFirstOrDefaultAsync<RecipientViewModel>(
                        nextRecipientQuery, new { TemplateId = templateId });

                    if (nextRecipient != null)
                    {
                        // Update workflow to next recipient
                        var updateWorkflowQuery = @"
                            UPDATE TemplateSignatureWorkflow 
                            SET CurrentRecipientOrder = @CurrentRecipientOrder,
                                ModifiedDate = @ModifiedDate
                            WHERE TemplateId = @TemplateId AND IsActive = 1";

                        await connection.ExecuteAsync(updateWorkflowQuery, new
                        {
                            TemplateId = templateId,
                            CurrentRecipientOrder = nextRecipient.SigningOrder,
                            ModifiedDate = DateTime.Now
                        });

                        // ✅ SEND EMAIL TO NEXT RECIPIENT
                        var emailSent = await _emailService.SendSignatureRequestEmailAsync(
                            templateId,
                            nextRecipient.Name,
                            nextRecipient.Email,
                            templateName ?? "Untitled Document"
                        );

                        return Ok(new
                        {
                            StatusCode = 200,
                            Message = emailSent
                                ? $"Thanks"
                                : $"Signature completed",
                            NextRecipient = nextRecipient,
                            EmailSent = emailSent
                        });
                    }
                    else
                    {
                        // All recipients completed - mark workflow as completed
                        var completeWorkflowQuery = @"
                            UPDATE TemplateSignatureWorkflow 
                            SET WorkflowStatus = 'Completed',
                                CompletedDate = @CompletedDate,
                                ModifiedDate = @ModifiedDate
                            WHERE TemplateId = @TemplateId AND IsActive = 1";

                        await connection.ExecuteAsync(completeWorkflowQuery, new
                        {
                            TemplateId = templateId,
                            CompletedDate = DateTime.Now,
                            ModifiedDate = DateTime.Now
                        });

                        return Ok(new
                        {
                            StatusCode = 200,
                            Message = "All signatures completed!",
                            WorkflowCompleted = true
                        });
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while completing signature",
                    Error = ex.Message
                });
            }
        }

        // Get all employees for recipient dropdown
        // Get all employees AND clients for recipient dropdown (UPDATED METHOD)
        [HttpGet]
        [Route("api/template/employees")]
        public async Task<IActionResult> GetEmployeesForRecipients()
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Get employees
                    var employeeQuery = @"
                SELECT 
                    E.Id,
                    CONCAT(E.FirstName, ' ', E.LastName) AS Name,
                    E.Email,
                    'Employee' AS Type
                FROM Employee E
                WHERE E.Status = 1 AND E.Email IS NOT NULL
                ORDER BY E.FirstName, E.LastName";

                    var employees = await connection.QueryAsync<dynamic>(employeeQuery);

                    // Get clients
                    var clientQuery = @"
                SELECT 
                    C.Id,
                    CONCAT(C.FirstName, ' ', C.LastName) AS Name,
                    C.Email,
                    'Client' AS Type
                FROM Clients C
                WHERE C.IsActive = 1 AND C.Email IS NOT NULL
                ORDER BY C.FirstName, C.LastName";

                    var clients = await connection.QueryAsync<dynamic>(clientQuery);

                    // Combine both lists
                    var allRecipients = employees.Concat(clients).ToList();

                    return Ok(new
                    {
                        StatusCode = 200,
                        Employees = allRecipients
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while retrieving recipients",
                    Error = ex.Message
                });
            }
        }

        // Add new client
        [HttpPost]
        [Route("api/template/client/add")]
        public async Task<IActionResult> AddClient([FromBody] AddClientRequest request)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

                if (string.IsNullOrWhiteSpace(request.FirstName) ||
                    string.IsNullOrWhiteSpace(request.LastName) ||
                    string.IsNullOrWhiteSpace(request.Email))
                {
                    return BadRequest(new
                    {
                        StatusCode = 400,
                        Message = "First Name, Last Name, and Email are required"
                    });
                }

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Check if email already exists
                    var checkEmailQuery = @"
                SELECT COUNT(1) 
                FROM Clients 
                WHERE Email = @Email AND IsActive = 1";

                    var emailExists = await connection.ExecuteScalarAsync<int>(
                        checkEmailQuery,
                        new { Email = request.Email });

                    if (emailExists > 0)
                    {
                        return BadRequest(new
                        {
                            StatusCode = 400,
                            Message = "A client with this email already exists"
                        });
                    }

                    // Insert new client
                    var insertQuery = @"
                INSERT INTO Clients 
                (FirstName, LastName, Email, PhoneNumber, Address, City, State, ZipCode, Country,
                 CreatedById, CreatedBy, CreatedDate, IsActive)
                VALUES 
                (@FirstName, @LastName, @Email, @PhoneNumber, @Address, @City, @State, @ZipCode, @Country,
                 @CreatedById, @CreatedBy, @CreatedDate, 1);
                SELECT CAST(SCOPE_IDENTITY() as int);";

                    var clientId = await connection.ExecuteScalarAsync<int>(insertQuery, new
                    {
                        FirstName = request.FirstName,
                        LastName = request.LastName,
                        Email = request.Email,
                        PhoneNumber = request.PhoneNumber,
                        Address = request.Address,
                        City = request.City,
                        State = request.State,
                        ZipCode = request.ZipCode,
                        Country = request.Country,
                        CreatedById = loggedinUserId,
                        CreatedBy = fullName,
                        CreatedDate = DateTime.Now
                    });

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Client added successfully",
                        Client = new
                        {
                            Id = clientId,
                            Name = $"{request.FirstName} {request.LastName}",
                            Email = request.Email,
                            Type = "Client"
                        }
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while adding the client",
                    Error = ex.Message
                });
            }
        }

        // Get all clients
        [HttpGet]
        [Route("api/template/clients")]
        public async Task<IActionResult> GetClients()
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = @"
                SELECT 
                    Id,
                    FirstName,
                    LastName,
                    CONCAT(FirstName, ' ', LastName) AS FullName,
                    Email,
                    PhoneNumber,
                    Address,
                    City,
                    State,
                    ZipCode,
                    Country,
                    CreatedDate
                FROM Clients
                WHERE IsActive = 1
                ORDER BY FirstName, LastName";

                    var clients = await connection.QueryAsync<dynamic>(query);

                    return Ok(new
                    {
                        StatusCode = 200,
                        Clients = clients.ToList()
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while retrieving clients",
                    Error = ex.Message
                });
            }
        }

        // Add this new API endpoint after the existing methods (around line 400)

        /// <summary>
        /// Enable template - Set IsTemplateEnabled flag when "Use Template" is clicked
        /// </summary>
        [HttpPost]
        [Route("api/template/{id}/enable")]
        public async Task<IActionResult> EnableTemplate(int id)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    var query = @"
                UPDATE Templates 
                SET 
                    IsTemplateEnabled = 1,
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
                        return NotFound(new
                        {
                            StatusCode = 404,
                            Message = "Template not found"
                        });
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Template enabled successfully",
                        IsTemplateEnabled = true
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while enabling the template",
                    Error = ex.Message
                });
            }
        }

        // ADD THIS METHOD: View for recipient to sign document
        // ADD THIS METHOD: Update your SignDocumentByQuery action (around line 650)
        // Replace your existing SignDocumentByQuery method (around line 900)
        [HttpGet]
        [Route("Template/Sign")]
        public async Task<IActionResult> SignDocumentByQuery(int templateId, string email)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Get template
                    var template = await connection.QueryFirstOrDefaultAsync<Template>(
                        "SELECT * FROM Templates WHERE Id = @Id AND IsActive = 1",
                        new { Id = templateId });

                    if (template == null)
                    {
                        return NotFound("Template not found");
                    }

                    // Get recipient
                    var recipient = await connection.QueryFirstOrDefaultAsync<TemplateRecipient>(
                        @"SELECT * FROM TemplateRecipients 
                  WHERE TemplateId = @TemplateId AND RecipientEmail = @Email AND IsActive = 1",
                        new { TemplateId = templateId, Email = email });

                    if (recipient == null)
                    {
                        return Unauthorized("You are not authorized to sign this document");
                    }

                    // Get workflow
                    var workflow = await connection.QueryFirstOrDefaultAsync<TemplateSignatureWorkflow>(
                        "SELECT * FROM TemplateSignatureWorkflow WHERE TemplateId = @TemplateId AND IsActive = 1",
                        new { TemplateId = templateId });

                    // Check if it's this recipient's turn
                    if (workflow != null && workflow.CurrentRecipientOrder != recipient.SigningOrder)
                    {
                        return Content(
                            "<html><body style='font-family: Arial; text-align: center; padding: 50px;'>" +
                            "<h2 style='color: #f59e0b;'>⏳ Please wait for your turn</h2>" +
                            "<p style='color: #6b7280; font-size: 16px;'>The document is currently with another recipient.</p>" +
                            "<p style='margin-top: 20px;'><a href='/' style='color: #3b82f6; text-decoration: none;'>← Go to Home</a></p>" +
                            "</body></html>",
                            "text/html"
                        );
                    }

                    // Mark as viewed
                    if (recipient.ViewedDate == null)
                    {
                        await connection.ExecuteAsync(
                            @"UPDATE TemplateRecipients 
                      SET ViewedDate = @ViewedDate, Status = 'Viewed', ModifiedDate = @ModifiedDate
                      WHERE Id = @Id",
                            new { Id = recipient.Id, ViewedDate = DateTime.Now, ModifiedDate = DateTime.Now });
                    }

                    // Get all recipients for status display
                    var allRecipients = await connection.QueryAsync<TemplateRecipient>(
                        @"SELECT * FROM TemplateRecipients 
                  WHERE TemplateId = @TemplateId AND IsActive = 1 
                  ORDER BY SigningOrder",
                        new { TemplateId = templateId });

                    // ✅ NEW: Fetch previously saved text field values
                    var textFieldValuesQuery = @"
                SELECT ElementId, RecipientEmail, FieldValue 
                FROM TextFieldResponses 
                WHERE TemplateId = @TemplateId AND IsActive = 1";

                    var textFieldValues = await connection.QueryAsync<dynamic>(textFieldValuesQuery, new { TemplateId = templateId });

                    // ✅ NEW: Fetch previously saved signatures
                    var signaturesQuery = @"
                SELECT ElementId, RecipientEmail, SignatureData 
                FROM SignatureFields 
                WHERE TemplateId = @TemplateId AND IsActive = 1";

                    var signatures = await connection.QueryAsync<dynamic>(signaturesQuery, new { TemplateId = templateId });

                    // Fetch user data from Employee or Client table
                    var userDataQuery = @"
                SELECT 
                    CONCAT(E.FirstName, ' ', E.LastName) AS FullName,
                    E.FirstName,
                    E.LastName,
                    E.Email,
                    E.PhoneNumber AS Phone,
                    E.SiteName AS Location
                FROM Employee E
                WHERE E.Email = @Email AND E.Status = 1
                
                UNION ALL
                
                SELECT 
                    CONCAT(C.FirstName, ' ', C.LastName) AS FullName,
                    C.FirstName,
                    C.LastName,
                    C.Email,
                    C.PhoneNumber AS Phone,
                    NULL AS Location
                FROM Clients C
                WHERE C.Email = @Email AND C.IsActive = 1";

                    var userDataRaw = await connection.QueryFirstOrDefaultAsync<dynamic>(userDataQuery, new { Email = email });

                    // Process the Location JSON to extract site names
                    string locationNames = null;
                    if (userDataRaw != null && userDataRaw.Location != null)
                    {
                        try
                        {
                            var locationJson = userDataRaw.Location.ToString();
                            using (JsonDocument doc = JsonDocument.Parse(locationJson))
                            {
                                var root = doc.RootElement;
                                if (root.ValueKind == JsonValueKind.Array)
                                {
                                    var siteNames = new List<string>();
                                    foreach (var site in root.EnumerateArray())
                                    {
                                        if (site.TryGetProperty("name", out JsonElement nameElement))
                                        {
                                            siteNames.Add(nameElement.GetString());
                                        }
                                    }
                                    locationNames = string.Join(", ", siteNames);
                                }
                            }
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"❌ Error parsing location JSON: {ex.Message}");
                            locationNames = null;
                        }
                    }

                    var userData = new
                    {
                        FullName = userDataRaw?.FullName,
                        FirstName = userDataRaw?.FirstName,
                        LastName = userDataRaw?.LastName,
                        Email = userDataRaw?.Email,
                        Phone = userDataRaw?.Phone,
                        Location = locationNames
                    };

                    ViewBag.Template = template;
                    ViewBag.CurrentRecipient = recipient;
                    ViewBag.AllRecipients = allRecipients;
                    ViewBag.Workflow = workflow;
                    ViewBag.UserData = userData;
                    ViewBag.TextFieldValues = textFieldValues; // ✅ Pass saved text values
                    ViewBag.Signatures = signatures; // ✅ Pass saved signatures

                    return View("SignDocument");
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Error: {ex.Message}");
            }
        }

        // Add this new action method after the SignDocumentByQuery method (around line 950):

        /// <summary>
        /// Preview signed document - Read-only view showing all signatures and responses
        /// </summary>
        [HttpGet]
        [Route("Template/Preview/{id}")]
        public async Task<IActionResult> PreviewSignedDocument(int id)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Get template
                    var template = await connection.QueryFirstOrDefaultAsync<Template>(
                        "SELECT * FROM Templates WHERE Id = @Id AND IsActive = 1",
                        new { Id = id });

                    if (template == null)
                    {
                        return NotFound("Template not found");
                    }

                    // Get all recipients with their status
                    var recipients = await connection.QueryAsync<TemplateRecipient>(
                        @"SELECT * FROM TemplateRecipients 
                  WHERE TemplateId = @TemplateId AND IsActive = 1 
                  ORDER BY SigningOrder",
                        new { TemplateId = id });

                    // Get all saved text field values
                    var textFieldValuesQuery = @"
                SELECT ElementId, RecipientEmail, FieldValue 
                FROM TextFieldResponses 
                WHERE TemplateId = @TemplateId AND IsActive = 1";

                    var textFieldValues = await connection.QueryAsync<dynamic>(
                        textFieldValuesQuery, new { TemplateId = id });

                    // Get all saved signatures
                    var signaturesQuery = @"
                SELECT ElementId, RecipientEmail, SignatureData 
                FROM SignatureFields 
                WHERE TemplateId = @TemplateId AND IsActive = 1";

                    var signatures = await connection.QueryAsync<dynamic>(
                        signaturesQuery, new { TemplateId = id });

                    // Get workflow status
                    var workflow = await connection.QueryFirstOrDefaultAsync<TemplateSignatureWorkflow>(
                        "SELECT * FROM TemplateSignatureWorkflow WHERE TemplateId = @TemplateId AND IsActive = 1",
                        new { TemplateId = id });

                    ViewBag.Template = template;
                    ViewBag.AllRecipients = recipients;
                    ViewBag.TextFieldValues = textFieldValues;
                    ViewBag.Signatures = signatures;
                    ViewBag.Workflow = workflow;
                    ViewBag.IsPreviewMode = true; // Flag to indicate read-only mode

                    return View("PreviewSignedDocument");
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, $"Error loading preview: {ex.Message}");
            }
        }

        // Add this method after SaveSignature (around line 1050)
        [HttpPost]
        [Route("api/template/textfield/save")]
        public async Task<IActionResult> SaveTextField([FromBody] SaveTextFieldRequest request)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();

                    // Check if this field already has a value for this recipient (for updates)
                    var checkQuery = @"
                SELECT Id FROM TextFieldResponses 
                WHERE TemplateId = @TemplateId 
                  AND ElementId = @ElementId 
                  AND RecipientEmail = @RecipientEmail 
                  AND IsActive = 1";

                    var existingId = await connection.QueryFirstOrDefaultAsync<int?>(checkQuery, new
                    {
                        TemplateId = request.TemplateId,
                        ElementId = request.ElementId,
                        RecipientEmail = request.RecipientEmail
                    });

                    if (existingId.HasValue)
                    {
                        // Update existing value
                        var updateQuery = @"
                    UPDATE TextFieldResponses 
                    SET FieldValue = @FieldValue,
                        ModifiedDate = @ModifiedDate
                    WHERE Id = @Id";

                        await connection.ExecuteAsync(updateQuery, new
                        {
                            Id = existingId.Value,
                            FieldValue = request.FieldValue,
                            ModifiedDate = DateTime.Now
                        });
                    }
                    else
                    {
                        // Insert new value
                        var insertQuery = @"
                    INSERT INTO TextFieldResponses 
                    (TemplateId, ElementId, RecipientEmail, FieldValue, CreatedDate, IsActive)
                    VALUES 
                    (@TemplateId, @ElementId, @RecipientEmail, @FieldValue, @CreatedDate, 1)";

                        await connection.ExecuteAsync(insertQuery, new
                        {
                            TemplateId = request.TemplateId,
                            ElementId = request.ElementId,
                            RecipientEmail = request.RecipientEmail,
                            FieldValue = request.FieldValue,
                            CreatedDate = DateTime.Now
                        });
                    }

                    return Ok(new
                    {
                        StatusCode = 200,
                        Message = "Text field saved successfully"
                    });
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error saving text field",
                    Error = ex.Message
                });
            }
        }

        public class SaveTextFieldRequest
        {
            public int TemplateId { get; set; }
            public string ElementId { get; set; }
            public string RecipientEmail { get; set; }
            public string FieldValue { get; set; }
        }

        // ADD THIS METHOD: Save signature data
        [HttpPost]
        [Route("api/template/signature/save")]
        public async Task<IActionResult> SaveSignature([FromBody] SaveSignatureRequest request)
        {
            try
            {
                using (var connection = _context.CreateConnection())
                {
                    connection.Open();
                    using (var transaction = connection.BeginTransaction())
                    {
                        try
                        {
                            // Save signature field
                            var insertQuery = @"
                        INSERT INTO SignatureFields 
                        (TemplateId, ElementId, RecipientEmail, SignatureData, Width, Height, PositionX, PositionY, PageNumber, SignedDate, IsActive, CreatedDate)
                        VALUES 
                        (@TemplateId, @ElementId, @RecipientEmail, @SignatureData, @Width, @Height, @PositionX, @PositionY, @PageNumber, @SignedDate, 1, @CreatedDate)";

                            await connection.ExecuteAsync(insertQuery, new
                            {
                                TemplateId = request.TemplateId,
                                ElementId = request.ElementId,
                                RecipientEmail = request.RecipientEmail,
                                SignatureData = request.SignatureData,
                                Width = request.Width,
                                Height = request.Height,
                                PositionX = request.PositionX,
                                PositionY = request.PositionY,
                                PageNumber = request.PageNumber,
                                SignedDate = DateTime.Now,
                                CreatedDate = DateTime.Now
                            }, transaction);

                            transaction.Commit();

                            return Ok(new
                            {
                                StatusCode = 200,
                                Message = "Signature saved successfully"
                            });
                        }
                        catch
                        {
                            transaction.Rollback();
                            throw;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "Error saving signature",
                    Error = ex.Message
                });
            }
        }

        [HttpGet("api/template/GetUserFields")]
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
                    new { Value = "user.phone", Label = "Phone", Category = "User Fields" },
                    new { Value = "user.location", Label = "Location", Category = "User Fields" },
                    new { Value = "contact.applying_for", Label = "Applying For", Category = "Contact Fields" },
                    new { Value = "contact.date_of_acceptance", Label = "Date of Acceptance", Category = "Contact Fields" }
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

        // ✅ NEW: API endpoint to finish/complete a template
        [HttpPost]
        [Route("api/template/finish/{id}")]
        public async Task<IActionResult> FinishTemplate(int id)
        {
            try
            {
                var loggedinUserId = Convert.ToInt32(HttpContext.Session.GetString("UserId"));
                var loggedinUserFirstName = HttpContext.Session.GetString("FirstName");
                var loggedinUserLastName = HttpContext.Session.GetString("LastName");
                var fullName = $"{loggedinUserFirstName} {loggedinUserLastName}";

                using (var connection = _context.CreateConnection())
                {
                    connection.Open();
                    using (var transaction = connection.BeginTransaction())
                    {
                        try
                        {
                            // 1. Get template information
                            var templateQuery = @"
							                        SELECT Id, Name, HtmlContent 
							                        FROM Templates 
							                        WHERE Id = @Id AND IsActive = 1";

                            var template = await connection.QueryFirstOrDefaultAsync<Template>(
                                templateQuery, new { Id = id }, transaction);

                            if (template == null)
                            {
                                return NotFound(new { StatusCode = 404, Message = "Template not found" });
                            }

                            // 2. Update template status to Completed
                            var updateTemplateQuery = @"
								                        UPDATE Templates 
								                        SET Status = 'Completed',
								                            CompletedDate = @CompletedDate,
								                            ModifiedById = @ModifiedById,
								                            ModifiedBy = @ModifiedBy,
								                            ModifiedDate = @ModifiedDate
								                        WHERE Id = @Id AND IsActive = 1";

                            await connection.ExecuteAsync(updateTemplateQuery, new
                            {
                                Id = id,
                                CompletedDate = DateTime.Now,
                                ModifiedById = loggedinUserId,
                                ModifiedBy = fullName,
                                ModifiedDate = DateTime.Now
                            }, transaction);

                            // 3. Get primary recipient or first recipient to associate the document
                            var recipientQuery = @"
							                        SELECT TOP 1 
							                            RecipientEmail,
							                            RecipientName
							                        FROM TemplateRecipients
							                        WHERE TemplateId = @TemplateId 
							                            AND IsActive = 1
							                        ORDER BY 
							                            CASE WHEN IsPrimary = 1 THEN 0 ELSE 1 END,
							                            SigningOrder";

                            var recipient = await connection.QueryFirstOrDefaultAsync<dynamic>(
                                recipientQuery, new { TemplateId = id }, transaction);

                            // 4. Get employee code from recipient email if available
                            string employeeCode = null;
                            if (recipient != null)
                            {
                                var employeeCodeQuery = @"
							                            SELECT EmployeeCode 
							                            FROM Employee 
							                            WHERE Email = @Email AND Status = 1";

                                employeeCode = await connection.QueryFirstOrDefaultAsync<string>(
                                    employeeCodeQuery, new { Email = recipient.RecipientEmail }, transaction);
                            }

                            // 5. Generate document URL (you can customize this to save the actual document)
                            var documentUrl = $"/Template/Preview/{template.Id}";
                            var documentName = $"{template.Name}.pdf"; // or .html depending on your requirement

                            // 6. Insert entry into EmployeeDocuments table
                            var insertDocumentQuery = @"
								                        INSERT INTO EmployeeDocuments 
								                        (EmployeeCode, DocumentName, DocumentUrl, CreatedById, CreatedBy, CreatedDate, IsActive)
								                        VALUES 
								                        (@EmployeeCode, @DocumentName, @DocumentUrl, @CreatedById, @CreatedBy, @CreatedDate, 1)";

                            await connection.ExecuteAsync(insertDocumentQuery, new
                            {
                                EmployeeCode = employeeCode,
                                DocumentName = documentName,
                                DocumentUrl = documentUrl,
                                CreatedById = loggedinUserId,
                                CreatedBy = fullName,
                                CreatedDate = DateTime.Now
                            }, transaction);

                            // 7. Update workflow status if exists
                            var updateWorkflowQuery = @"
								                        UPDATE TemplateSignatureWorkflow 
								                        SET WorkflowStatus = 'Completed',
								                            CompletedDate = @CompletedDate,
								                            ModifiedDate = @ModifiedDate
								                        WHERE TemplateId = @TemplateId AND IsActive = 1";

                            await connection.ExecuteAsync(updateWorkflowQuery, new
                            {
                                TemplateId = id,
                                CompletedDate = DateTime.Now,
                                ModifiedDate = DateTime.Now
                            }, transaction);

                            transaction.Commit();

                            return Ok(new
                            {
                                StatusCode = 200,
                                Message = "Template marked as completed and saved to employee documents",
                                DocumentUrl = documentUrl
                            });
                        }
                        catch (Exception ex)
                        {
                            transaction.Rollback();
                            throw new Exception($"Failed to complete template: {ex.Message}", ex);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, new
                {
                    StatusCode = 500,
                    Message = "An error occurred while marking the template as completed",
                    Error = ex.Message
                });
            }
        }

        // Find the GenerateHtmlFromPages method (around line 1070) and UPDATE it:
        private string GenerateHtmlFromPages(List<TemplatePage> pages)
        {
            var htmlBuilder = new StringBuilder();

            htmlBuilder.AppendLine("<!DOCTYPE html>");
            htmlBuilder.AppendLine("<html lang='en'>");
            htmlBuilder.AppendLine("<head>");
            htmlBuilder.AppendLine("<meta charset='UTF-8'>");
            htmlBuilder.AppendLine("<meta name='viewport' content='width=device-width, initial-scale=1.0'>");
            htmlBuilder.AppendLine("<title>Template Document</title>");
            htmlBuilder.AppendLine("<style>");
            htmlBuilder.AppendLine("body { font-family: 'Open Sans', Arial, sans-serif; margin: 0; padding: 0; }");
            htmlBuilder.AppendLine(".page-container { background: #fff; padding: 60px; margin: 20px auto; width: 794px; min-height: 1123px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); position: relative; }");
            htmlBuilder.AppendLine("</style>");
            htmlBuilder.AppendLine("</head>");
            htmlBuilder.AppendLine("<body>");

            foreach (var page in pages)
            {
                htmlBuilder.AppendLine($"<div class='page-container' data-page='{page.PageNumber}'>");

                foreach (var element in page.Elements)
                {
                    // Extract signer from Properties dictionary
                    var signer = "";
                    if (element.Properties != null && element.Properties.ContainsKey("signer"))
                    {
                        signer = element.Properties["signer"]?.ToString() ?? "";
                    }

                    // ✅ NEW: Extract custom values for text fields
                    var customValuesAttr = "";
                    if (element.Type == "text-field" && element.Properties != null && element.Properties.ContainsKey("customValues"))
                    {
                        var customValues = element.Properties["customValues"];
                        if (customValues != null)
                        {
                            try
                            {
                                var json = System.Text.Json.JsonSerializer.Serialize(customValues);
                                // ✅ Escape quotes for HTML attribute
                                customValuesAttr = $" data-custom-values='{json.Replace("'", "&apos;")}'";
                            }
                            catch (Exception ex)
                            {
                                Console.WriteLine($"❌ Error serializing custom values: {ex.Message}");
                            }
                        }
                    }

                    // ✅ Include custom-values attribute in the HTML
                    htmlBuilder.AppendLine($"<div class='doc-element' id='{element.Id}' data-type='{element.Type}' data-signer='{signer}'{customValuesAttr} style='{element.Styles}'>");
                    htmlBuilder.AppendLine(element.Content); // Inner content
                    htmlBuilder.AppendLine("</div>");
                }

                htmlBuilder.AppendLine("</div>");
            }

            htmlBuilder.AppendLine("</body>");
            htmlBuilder.AppendLine("</html>");

            return htmlBuilder.ToString();
        }

        // ✅ NEW METHOD: Generate HTML with proper data-custom-values attributes
        private string GenerateHtmlFromPagesWithCustomValues(List<TemplatePage> pages)
        {
            var htmlBuilder = new StringBuilder();

            htmlBuilder.AppendLine("<!DOCTYPE html>");
            htmlBuilder.AppendLine("<html lang='en'>");
            htmlBuilder.AppendLine("<head>");
            htmlBuilder.AppendLine("<meta charset='UTF-8'>");
            htmlBuilder.AppendLine("<meta name='viewport' content='width=device-width, initial-scale=1.0'>");
            htmlBuilder.AppendLine("<title>Template Document</title>");
            htmlBuilder.AppendLine("<style>");
            htmlBuilder.AppendLine("body { font-family: 'Open Sans', Arial, sans-serif; margin: 0; padding: 0; }");
            htmlBuilder.AppendLine(".page-container { background: #fff; padding: 60px; margin: 20px auto; width: 794px; min-height: 1123px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); position: relative; }");
            htmlBuilder.AppendLine("</style>");
            htmlBuilder.AppendLine("</head>");
            htmlBuilder.AppendLine("<body>");

            foreach (var page in pages)
            {
                htmlBuilder.AppendLine($"<div class='page-container' data-page='{page.PageNumber}'>");

                foreach (var element in page.Elements)
                {
                    // ✅ Extract signer from Properties dictionary
                    var signer = "";
                    if (element.Properties != null && element.Properties.ContainsKey("signer"))
                    {
                        signer = element.Properties["signer"]?.ToString() ?? "";
                    }

                    // ✅ Build data attributes string
                    var dataAttributesBuilder = new StringBuilder();
                    dataAttributesBuilder.Append($" data-signer=\"{signer}\"");

                    // ✅ CRITICAL FIX: Add data-custom-values for text fields
                    if (element.Type == "text-field" && element.Properties != null && element.Properties.ContainsKey("customValues"))
                    {
                        try
                        {
                            var customValuesObj = element.Properties["customValues"];
                            string customValuesJson = null;

                            // ✅ Handle JsonElement type (from deserialization)
                            if (customValuesObj is System.Text.Json.JsonElement jsonElement)
                            {
                                if (jsonElement.ValueKind == System.Text.Json.JsonValueKind.Array)
                                {
                                    customValuesJson = System.Text.Json.JsonSerializer.Serialize(jsonElement);
                                }
                            }
                            // ✅ Handle List or Array types
                            else if (customValuesObj != null)
                            {
                                customValuesJson = System.Text.Json.JsonSerializer.Serialize(customValuesObj);
                            }

                            // ✅ Add attribute if we have valid data
                            if (!string.IsNullOrEmpty(customValuesJson) && customValuesJson != "[]" && customValuesJson != "null")
                            {
                                // Escape double quotes for HTML attribute
                                var escapedJson = customValuesJson.Replace("\"", "&quot;");
                                dataAttributesBuilder.Append($" data-custom-values=\"{escapedJson}\"");

                                Console.WriteLine($"✅ Added custom-values to {element.Id}: {customValuesJson}");
                            }
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"❌ Error adding custom values for {element.Id}: {ex.Message}");
                        }
                    }

                    // ✅ Add required attribute for text fields
                    if (element.Type == "text-field" && element.Properties != null && element.Properties.ContainsKey("required"))
                    {
                        var required = element.Properties["required"]?.ToString()?.ToLower() ?? "false";
                        dataAttributesBuilder.Append($" data-required=\"{required}\"");
                    }

                    // ✅ Add date-specific attributes
                    if (element.Type == "date" && element.Properties != null)
                    {
                        if (element.Properties.ContainsKey("dateFormat"))
                        {
                            dataAttributesBuilder.Append($" data-date-format=\"{element.Properties["dateFormat"]}\"");
                        }
                        if (element.Properties.ContainsKey("required"))
                        {
                            var required = element.Properties["required"]?.ToString()?.ToLower() ?? "false";
                            dataAttributesBuilder.Append($" data-required=\"{required}\"");
                        }
                    }

                    // ✅ CRITICAL FIX: Include data attributes in the element HTML
                    htmlBuilder.AppendLine($"<div class='doc-element' id='{element.Id}' data-type='{element.Type}'{dataAttributesBuilder} style='{element.Styles}'>");
                    htmlBuilder.AppendLine(element.Content); // Inner content
                    htmlBuilder.AppendLine("</div>");
                }

                htmlBuilder.AppendLine("</div>");
            }

            htmlBuilder.AppendLine("</body>");
            htmlBuilder.AppendLine("</html>");

            return htmlBuilder.ToString();
        }
    }

    // ADD THIS CLASS: Request model for saving signature
    public class SaveSignatureRequest
    {
        public int TemplateId { get; set; }
        public string ElementId { get; set; }
        public string RecipientEmail { get; set; }
        public string SignatureData { get; set; }
        public int? Width { get; set; }
        public int? Height { get; set; }
        public int? PositionX { get; set; }
        public int? PositionY { get; set; }
        public int PageNumber { get; set; }
    }

    public class AddClientRequest
    {
        public string FirstName { get; set; }
        public string LastName { get; set; }
        public string Email { get; set; }
        public string? PhoneNumber { get; set; }
        public string? Address { get; set; }
        public string? City { get; set; }
        public string? State { get; set; }
        public string? ZipCode { get; set; }
        public string? Country { get; set; }
    }
}
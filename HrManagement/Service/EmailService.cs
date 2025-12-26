using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace HrManagement.Services
{
    public interface IEmailService
    {
        Task<bool> SendEmailAsync(string toEmail, string toName, string subject, string htmlBody);
        Task<bool> SendSignatureRequestEmailAsync(int templateId, string recipientName, string recipientEmail, string templateName);
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;
        private readonly string _smtpServer;
        private readonly string _smtpUserName;
        private readonly string _smtpPassword;
        private readonly int _smtpPort;
        private readonly bool _smtpEnabled;
        private readonly bool _enableSsl;

        public EmailService(IConfiguration configuration)
        {
            _configuration = configuration;
            _smtpServer = _configuration["EmailConfigurations:SMTPServer"];
            _smtpUserName = _configuration["EmailConfigurations:SMTPUserName"];
            _smtpPassword = _configuration["EmailConfigurations:SMTPPassword"];
            _smtpPort = int.Parse(_configuration["EmailConfigurations:SMTPPort"]);
            _smtpEnabled = bool.Parse(_configuration["EmailConfigurations:SMTPEnabled"]);
            _enableSsl = bool.Parse(_configuration["EmailConfigurations:EnableSsl"]);
        }

        public async Task<bool> SendEmailAsync(string toEmail, string toName, string subject, string htmlBody)
        {
            if (!_smtpEnabled)
            {
                Console.WriteLine("⚠️ SMTP is disabled. Email not sent.");
                return false;
            }

            try
            {
                var message = new MimeMessage();
                message.From.Add(new MailboxAddress("HR Management System", _smtpUserName));
                message.To.Add(new MailboxAddress(toName, toEmail));
                message.Subject = subject;

                var bodyBuilder = new BodyBuilder
                {
                    HtmlBody = htmlBody
                };
                message.Body = bodyBuilder.ToMessageBody();

                using (var smtpClient = new SmtpClient())
                {
                    // ✅ For port 465 (implicit SSL)
                    if (_smtpPort == 465)
                    {
                        await smtpClient.ConnectAsync(_smtpServer, _smtpPort, SecureSocketOptions.SslOnConnect);
                    }
                    // ✅ For port 587 (STARTTLS)
                    else if (_smtpPort == 587)
                    {
                        await smtpClient.ConnectAsync(_smtpServer, _smtpPort, SecureSocketOptions.StartTls);
                    }
                    // ✅ For other ports
                    else
                    {
                        await smtpClient.ConnectAsync(_smtpServer, _smtpPort, _enableSsl);
                    }

                    // Authenticate
                    await smtpClient.AuthenticateAsync(_smtpUserName, _smtpPassword);

                    // Send email
                    await smtpClient.SendAsync(message);

                    // Disconnect
                    await smtpClient.DisconnectAsync(true);

                    Console.WriteLine($"✅ Email sent successfully to {toEmail}");
                    return true;
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"❌ Error sending email: {ex.Message}");
                Console.WriteLine($"Stack Trace: {ex.StackTrace}");
                return false;
            }
        }

        public async Task<bool> SendSignatureRequestEmailAsync(int templateId, string recipientName, string recipientEmail, string templateName)
        {
            // Generate signing URL
            var baseUrl = _configuration["AppSettings:BaseUrl"] ?? "https://hrms.chestermerephysio.ca";
            var signingUrl = $"{baseUrl}/Template/Sign?templateId={templateId}&email={recipientEmail}";
            //var signingUrl = $"{baseUrl}/Template/Sign/{templateId}/{Uri.EscapeDataString(recipientEmail)}";

            // Email HTML template (same as before)
            var htmlBody = $@"
<!DOCTYPE html>
<html lang='en'>
<head>
    <meta charset='UTF-8'>
    <meta name='viewport' content='width=device-width, initial-scale=1.0'>
    <title>Document Signature Request</title>
</head>
<body style='margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f5f7fa;'>
    <table width='100%' cellpadding='0' cellspacing='0' style='background-color: #f5f7fa; padding: 40px 20px;'>
        <tr>
            <td align='center'>
                <!-- Main Container -->
                <table width='600' cellpadding='0' cellspacing='0' style='background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);'>
                    
                    <!-- Header -->
                    <tr>
                        <td style='background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); padding: 30px; text-align: center; border-radius: 8px 8px 0 0;'>
                            <h1 style='margin: 0; color: #ffffff; font-size: 28px; font-weight: 600;'>
                                📝 Document Ready for Signature
                            </h1>
                        </td>
                    </tr>

                    <!-- Content -->
                    <tr>
                        <td style='padding: 40px 30px;'>
                            <p style='margin: 0 0 20px 0; font-size: 18px; color: #111827; font-weight: 600;'>
                                Hello {recipientName},
                            </p>
                            
                            <p style='margin: 0 0 20px 0; font-size: 16px; color: #374151; line-height: 1.6;'>
                                A document is waiting for your signature. Please review and sign the document at your earliest convenience.
                            </p>

                            <!-- Document Info Box -->
                            <div style='background: #f0f9ff; border-left: 4px solid #3b82f6; padding: 20px; margin: 25px 0; border-radius: 4px;'>
                                <p style='margin: 0 0 10px 0; font-size: 14px; color: #6b7280; font-weight: 600; text-transform: uppercase;'>
                                    Document Name
                                </p>
                                <p style='margin: 0; font-size: 18px; color: #111827; font-weight: 600;'>
                                    {templateName}
                                </p>
                            </div>

                            <!-- CTA Button -->
                            <div style='text-align: center; margin: 30px 0;'>
                                <a href='{signingUrl}' 
                                   style='display: inline-block; padding: 16px 40px; background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); 
                                          color: #ffffff; text-decoration: none; border-radius: 8px; font-size: 16px; font-weight: 600; 
                                          box-shadow: 0 4px 6px rgba(59, 130, 246, 0.3); transition: all 0.3s;'>
                                    🖊️ Sign Document Now
                                </a>
                            </div>

                            <!-- Alternative Link -->
                            <div style='background: #f9fafb; padding: 20px; border-radius: 6px; margin-top: 25px;'>
                                <p style='margin: 0 0 10px 0; font-size: 13px; color: #6b7280;'>
                                    Or copy and paste this link into your browser:
                                </p>
                                <p style='margin: 0; font-size: 13px; color: #3b82f6; word-break: break-all;'>
                                    {signingUrl}
                                </p>
                            </div>

                            <!-- Important Notice -->
                            <div style='background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin-top: 25px; border-radius: 4px;'>
                                <p style='margin: 0; font-size: 13px; color: #92400e; line-height: 1.5;'>
                                    <strong>⚠️ Important:</strong> This document requires your signature to proceed. 
                                    Please complete the signing process as soon as possible.
                                </p>
                            </div>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style='background-color: #f9fafb; padding: 30px; text-align: center; border-radius: 0 0 8px 8px; border-top: 1px solid #e5e7eb;'>
                            <p style='margin: 0 0 10px 0; font-size: 14px; color: #6b7280;'>
                                This is an automated message from HR Management System
                            </p>
                            <p style='margin: 0; font-size: 12px; color: #9ca3af;'>
                                © {DateTime.Now.Year} HR Management System. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>";

            var subject = $"Action Required: Sign Document - {templateName}";
            return await SendEmailAsync(recipientEmail, recipientName, subject, htmlBody);
        }
    }
}
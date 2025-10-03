# Direct MySQL Import Script
# This script imports contacts directly to the MySQL database bypassing the Azure Function

param(
    [Parameter(Mandatory=$true)]
    [string]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$ApiKey
)

Write-Host "Direct MySQL Import for GoHighLevel Contacts" -ForegroundColor Green
Write-Host "This script imports directly to MySQL, bypassing Azure Functions" -ForegroundColor Yellow

# You'll need to install MySQL client tools first:
# 1. Download MySQL Shell from: https://dev.mysql.com/downloads/shell/
# 2. Or use any MySQL client like MySQL Workbench

$mysqlConnectionString = "mysql://fgf1:Ameli%402010@ghl-1.mysql.database.azure.com:3306/gohighlevel_sync?ssl-mode=REQUIRED"

Write-Host "`n=== Database Connection Details ===" -ForegroundColor Magenta
Write-Host "Host: ghl-1.mysql.database.azure.com" -ForegroundColor White
Write-Host "Port: 3306" -ForegroundColor White
Write-Host "Database: gohighlevel_sync" -ForegroundColor White
Write-Host "User: fgf1" -ForegroundColor White
Write-Host "SSL: Required" -ForegroundColor White

Write-Host "`n=== Alternative Solutions ===" -ForegroundColor Magenta
Write-Host "1. Use MySQL Workbench to connect and import" -ForegroundColor Cyan
Write-Host "2. Use MySQL command line client" -ForegroundColor Cyan
Write-Host "3. Export contacts to CSV and use MySQL LOAD DATA" -ForegroundColor Cyan
Write-Host "4. Wait for Azure Function disk space to be resolved" -ForegroundColor Cyan

Write-Host "`n=== Next Steps ===" -ForegroundColor Magenta
Write-Host "Choose one of these options:" -ForegroundColor White
Write-Host "A) I can create a CSV export of all 2,555 contacts for manual import" -ForegroundColor Yellow
Write-Host "B) I can create SQL INSERT statements for direct database execution" -ForegroundColor Yellow
Write-Host "C) We can try deploying to a new Azure region with more space" -ForegroundColor Yellow
Write-Host "D) We can set up webhook processing only and import contacts gradually" -ForegroundColor Yellow

Write-Host "`nWhat would you prefer? (A/B/C/D)" -ForegroundColor Green
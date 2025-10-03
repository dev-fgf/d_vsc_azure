# PowerShell script to import contacts directly from GoHighLevel
# Usage: .\import-from-ghl.ps1 -LocationId "your-location-id" -ApiKey "your-api-key"

param(
    [Parameter(Mandatory=$true)]
    [string]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$ApiKey
)

Write-Host "Importing contacts directly from GoHighLevel..." -ForegroundColor Green
Write-Host "Location ID: $LocationId" -ForegroundColor Yellow

# Prepare the request data
$requestBody = @{
    locationId = $LocationId
    apiKey = $ApiKey
} | ConvertTo-Json

# Function App endpoint
$endpoint = "https://ghl-integration-dev-func.azurewebsites.net/api/import/from-ghl"

try {
    Write-Host "Calling GoHighLevel import endpoint..." -ForegroundColor Cyan
    
    $response = Invoke-RestMethod -Uri $endpoint -Method POST -Body $requestBody -ContentType "application/json"
    
    Write-Host "Import completed successfully!" -ForegroundColor Green
    Write-Host "Status: $($response.status)" -ForegroundColor White
    Write-Host "Message: $($response.message)" -ForegroundColor White
    
    if ($response.summary) {
        Write-Host "`nImport Summary:" -ForegroundColor Magenta
        Write-Host "  Total Fetched: $($response.summary.totalFetched)" -ForegroundColor White
        Write-Host "  Success Count: $($response.summary.successCount)" -ForegroundColor Green
        Write-Host "  Error Count: $($response.summary.errorCount)" -ForegroundColor Red
        
        if ($response.summary.errors -and $response.summary.errors.Count -gt 0) {
            Write-Host "`nFirst few errors:" -ForegroundColor Red
            $response.summary.errors | ForEach-Object {
                Write-Host "  - $_" -ForegroundColor Yellow
            }
        }
    }
    
} catch {
    Write-Host "Import failed!" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    
    if ($_.Exception.Response) {
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response: $responseBody" -ForegroundColor Yellow
    }
}

Write-Host "`nScript completed." -ForegroundColor Green
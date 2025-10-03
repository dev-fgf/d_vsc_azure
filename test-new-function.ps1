# Test script for the new function app
Write-Host "Testing new function app: ghl-integration-v2" -ForegroundColor Green

# Test health endpoint
try {
    Write-Host "Testing health endpoint..." -ForegroundColor Yellow
    $health = Invoke-RestMethod -Uri "https://ghl-integration-v2.azurewebsites.net/api/health" -Method GET -TimeoutSec 30
    Write-Host "Health: $($health.message)" -ForegroundColor Green
} catch {
    Write-Host "Health check failed: $($_.Exception.Message)" -ForegroundColor Red
}

# Test database connectivity
try {
    Write-Host "Testing database connectivity..." -ForegroundColor Yellow
    $dbTest = Invoke-RestMethod -Uri "https://ghl-integration-v2.azurewebsites.net/api/test/db-connect" -Method GET -TimeoutSec 30
    Write-Host "Database: $($dbTest.message) - Contacts: $($dbTest.contactCount)" -ForegroundColor Green
} catch {
    Write-Host "Database test failed: $($_.Exception.Message)" -ForegroundColor Red
}

# Test bulk import
try {
    Write-Host "Testing bulk import..." -ForegroundColor Yellow
    
    $testContact = @{
        id = "test-v2-1"
        contactId = "test-v2-1"
        firstName = "TestV2"
        lastName = "User"
        email = "testv2@example.com"
        phone = ""
        address1 = ""
        city = ""
        state = ""
        postalCode = ""
        country = ""
        companyName = ""
        website = ""
        timezone = ""
        source = "test-v2"
        dateAdded = "2025-10-03T07:05:00.000Z"
        dateUpdated = "2025-10-03T07:05:00.000Z"
        tags = ""
        customFields = $null
    }

    $testData = @{ contacts = @($testContact) }
    $jsonBody = $testData | ConvertTo-Json -Depth 5

    $response = Invoke-RestMethod -Uri "https://ghl-integration-v2.azurewebsites.net/api/import/bulk" -Method POST -Body $jsonBody -ContentType "application/json" -TimeoutSec 60
    
    Write-Host "Bulk import successful!" -ForegroundColor Green
    Write-Host "Response: $($response.message)" -ForegroundColor White
    if ($response.summary) {
        Write-Host "Success: $($response.summary.successCount), Errors: $($response.summary.errorCount)" -ForegroundColor Cyan
    }
    
} catch {
    Write-Host "Bulk import failed: $($_.Exception.Message)" -ForegroundColor Red
}
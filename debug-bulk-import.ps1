# Simple test script to debug the bulk import issue
Write-Host "Testing bulk import endpoint..." -ForegroundColor Green

# Create a very simple test payload
$testContact = @{
    id = "debug-test-1"
    contactId = "debug-test-1"
    firstName = "Debug"
    lastName = "Test"
    email = "debug@test.com"
    phone = ""
    address1 = ""
    city = ""
    state = ""
    postalCode = ""
    country = ""
    companyName = ""
    website = ""
    timezone = ""
    source = "debug"
    dateAdded = "2025-10-03T05:30:00.000Z"
    dateUpdated = "2025-10-03T05:30:00.000Z"
    tags = ""
    customFields = $null
}

$testData = @{
    contacts = @($testContact)
}

$jsonBody = $testData | ConvertTo-Json -Depth 5

Write-Host "Test payload size: $($jsonBody.Length) bytes" -ForegroundColor Yellow
Write-Host "Payload:" -ForegroundColor Cyan
Write-Host $jsonBody

try {
    Write-Host "`nSending request..." -ForegroundColor Yellow
    
    $response = Invoke-WebRequest -Uri "https://ghl-integration-dev-func.azurewebsites.net/api/import/bulk" -Method POST -Body $jsonBody -ContentType "application/json" -UseBasicParsing
    
    Write-Host "Success!" -ForegroundColor Green
    Write-Host "Status Code: $($response.StatusCode)" -ForegroundColor White
    Write-Host "Response:" -ForegroundColor White
    Write-Host $response.Content
    
} catch {
    Write-Host "Error occurred!" -ForegroundColor Red
    Write-Host "Exception: $($_.Exception.Message)" -ForegroundColor Red
    
    if ($_.Exception.Response) {
        Write-Host "Status Code: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
        
        try {
            $errorStream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($errorStream)
            $errorBody = $reader.ReadToEnd()
            Write-Host "Error Response Body:" -ForegroundColor Red
            Write-Host $errorBody -ForegroundColor Yellow
        } catch {
            Write-Host "Could not read error response body" -ForegroundColor Red
        }
    }
}
# PowerShell script to fetch from GoHighLevel and import via bulk endpoint
# Usage: .\fetch-and-import.ps1 -LocationId "your-location-id" -ApiKey "your-api-key"

param(
    [Parameter(Mandatory=$true)]
    [string]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$ApiKey
)

Write-Host "Fetching contacts from GoHighLevel and importing to Azure..." -ForegroundColor Green
Write-Host "Location ID: $LocationId" -ForegroundColor Yellow

# Function to fetch all contacts from GoHighLevel
function Get-GHLContacts {
    param($LocationId, $ApiKey)
    
    $allContacts = @()
    $nextUrl = "https://services.leadconnectorhq.com/contacts/?locationId=$LocationId&limit=100"
    
    while ($nextUrl) {
        Write-Host "Fetching from: $nextUrl" -ForegroundColor Cyan
        
        $headers = @{
            'Authorization' = "Bearer $ApiKey"
            'Version' = '2021-07-28'
            'Content-Type' = 'application/json'
        }
        
        try {
            $response = Invoke-RestMethod -Uri $nextUrl -Method GET -Headers $headers
            
            if ($response.contacts) {
                $allContacts += $response.contacts
                Write-Host "Fetched $($response.contacts.Count) contacts, total: $($allContacts.Count)" -ForegroundColor White
            }
            
            # Check for next page
            $nextUrl = $response.meta.nextPageUrl
            
            # Small delay to avoid rate limiting
            if ($nextUrl) {
                Start-Sleep -Milliseconds 100
            }
            
        } catch {
            Write-Host "Error fetching contacts: $($_.Exception.Message)" -ForegroundColor Red
            throw
        }
    }
    
    return $allContacts
}

# Function to map GHL contact to our format
function Convert-GHLContact {
    param($ghlContact)
    
    return @{
        id = $ghlContact.id
        contactId = if ($ghlContact.contactId) { $ghlContact.contactId } else { $ghlContact.id }
        firstName = if ($ghlContact.firstName) { $ghlContact.firstName } else { "" }
        lastName = if ($ghlContact.lastName) { $ghlContact.lastName } else { "" }
        email = if ($ghlContact.email) { $ghlContact.email } else { "" }
        phone = if ($ghlContact.phone) { $ghlContact.phone } else { "" }
        address1 = if ($ghlContact.address1) { $ghlContact.address1 } else { "" }
        city = if ($ghlContact.city) { $ghlContact.city } else { "" }
        state = if ($ghlContact.state) { $ghlContact.state } else { "" }
        postalCode = if ($ghlContact.postalCode) { $ghlContact.postalCode } else { "" }
        country = if ($ghlContact.country) { $ghlContact.country } else { "" }
        companyName = if ($ghlContact.companyName) { $ghlContact.companyName } else { "" }
        website = if ($ghlContact.website) { $ghlContact.website } else { "" }
        timezone = if ($ghlContact.timezone) { $ghlContact.timezone } else { "" }
        source = if ($ghlContact.source) { $ghlContact.source } else { "gohighlevel" }
        dateAdded = if ($ghlContact.dateAdded) { $ghlContact.dateAdded } elseif ($ghlContact.dateCreated) { $ghlContact.dateCreated } else { (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss.fffZ") }
        dateUpdated = if ($ghlContact.dateUpdated) { $ghlContact.dateUpdated } elseif ($ghlContact.dateModified) { $ghlContact.dateModified } else { (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss.fffZ") }
        tags = if ($ghlContact.tags -is [array]) { $ghlContact.tags -join "," } elseif ($ghlContact.tags) { $ghlContact.tags } else { "" }
        customFields = if ($ghlContact.customFields) { $ghlContact.customFields } elseif ($ghlContact.customField) { $ghlContact.customField } else { $null }
    }
}

try {
    # Step 1: Fetch contacts from GoHighLevel
    Write-Host "`n=== Step 1: Fetching from GoHighLevel ===" -ForegroundColor Magenta
    $ghlContacts = Get-GHLContacts -LocationId $LocationId -ApiKey $ApiKey
    Write-Host "Successfully fetched $($ghlContacts.Count) contacts from GoHighLevel" -ForegroundColor Green
    
    # Step 2: Convert to our format
    Write-Host "`n=== Step 2: Converting contact format ===" -ForegroundColor Magenta
    $convertedContacts = @()
    foreach ($contact in $ghlContacts) {
        $convertedContacts += Convert-GHLContact -ghlContact $contact
    }
    Write-Host "Converted $($convertedContacts.Count) contacts to import format" -ForegroundColor Green
    
    # Step 3: Prepare import data
    $importData = @{
        contacts = $convertedContacts
    }
    
    $importJson = $importData | ConvertTo-Json -Depth 10 -Compress
    Write-Host "Prepared import data: $([math]::Round($importJson.Length / 1KB, 2)) KB" -ForegroundColor Yellow
    
    # Step 4: Import to Azure via bulk endpoint
    Write-Host "`n=== Step 3: Importing to Azure Database ===" -ForegroundColor Magenta
    $bulkEndpoint = "https://ghl-integration-dev-func.azurewebsites.net/api/import/bulk"
    
    $response = Invoke-RestMethod -Uri $bulkEndpoint -Method POST -Body $importJson -ContentType "application/json"
    
    Write-Host "Import completed successfully!" -ForegroundColor Green
    Write-Host "Status: $($response.status)" -ForegroundColor White
    Write-Host "Message: $($response.message)" -ForegroundColor White
    
    if ($response.summary) {
        Write-Host "`nImport Summary:" -ForegroundColor Magenta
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
    Write-Host "`nImport failed!" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    
    if ($_.Exception.Response) {
        try {
            $stream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $responseBody = $reader.ReadToEnd()
            Write-Host "Response: $responseBody" -ForegroundColor Yellow
        } catch {
            Write-Host "Could not read error response" -ForegroundColor Yellow
        }
    }
}

Write-Host "`nScript completed." -ForegroundColor Green
# PowerShell script to fetch from GoHighLevel and import via bulk endpoint in batches
# Usage: .\fetch-and-import-batches.ps1 -LocationId "your-location-id" -ApiKey "your-api-key"

param(
    [Parameter(Mandatory=$true)]
    [string]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$ApiKey,
    
    [Parameter(Mandatory=$false)]
    [int]$BatchSize = 50
)

Write-Host "Fetching contacts from GoHighLevel and importing to Azure in batches..." -ForegroundColor Green
Write-Host "Location ID: $LocationId" -ForegroundColor Yellow
Write-Host "Batch Size: $BatchSize contacts per batch" -ForegroundColor Yellow

# Function to fetch all contacts from GoHighLevel
function Get-GHLContacts {
    param($LocationId, $ApiKey)
    
    $allContacts = @()
    $nextUrl = "https://services.leadconnectorhq.com/contacts/?locationId=$LocationId&limit=100"
    
    while ($nextUrl) {
        Write-Host "Fetching from: $($nextUrl.Substring(0, [Math]::Min(80, $nextUrl.Length)))..." -ForegroundColor Cyan
        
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

# Function to import a batch of contacts
function Import-ContactBatch {
    param($contacts, $batchNumber, $totalBatches)
    
    $importData = @{
        contacts = $contacts
    }
    
    $importJson = $importData | ConvertTo-Json -Depth 10 -Compress
    $bulkEndpoint = "https://ghl-integration-dev-func.azurewebsites.net/api/import/bulk"
    
    Write-Host "  Batch $batchNumber/$totalBatches`: Importing $($contacts.Count) contacts ($([math]::Round($importJson.Length / 1KB, 2)) KB)" -ForegroundColor Cyan
    
    try {
        $response = Invoke-RestMethod -Uri $bulkEndpoint -Method POST -Body $importJson -ContentType "application/json"
        
        if ($response.summary) {
            Write-Host "    Success: $($response.summary.successCount), Errors: $($response.summary.errorCount)" -ForegroundColor Green
            return @{
                success = $response.summary.successCount
                errors = $response.summary.errorCount
                details = $response.summary.errors
            }
        } else {
            Write-Host "    Completed successfully" -ForegroundColor Green
            return @{
                success = $contacts.Count
                errors = 0
                details = @()
            }
        }
        
    } catch {
        Write-Host "    Failed: $($_.Exception.Message)" -ForegroundColor Red
        return @{
            success = 0
            errors = $contacts.Count
            details = @("Batch import failed: $($_.Exception.Message)")
        }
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
    
    # Step 3: Split into batches and import
    Write-Host "`n=== Step 3: Importing to Azure Database in Batches ===" -ForegroundColor Magenta
    
    $totalContacts = $convertedContacts.Count
    $totalBatches = [Math]::Ceiling($totalContacts / $BatchSize)
    $totalSuccess = 0
    $totalErrors = 0
    $allErrors = @()
    
    Write-Host "Total contacts: $totalContacts" -ForegroundColor White
    Write-Host "Batch size: $BatchSize" -ForegroundColor White
    Write-Host "Total batches: $totalBatches" -ForegroundColor White
    
    for ($i = 0; $i -lt $totalBatches; $i++) {
        $startIndex = $i * $BatchSize
        $endIndex = [Math]::Min($startIndex + $BatchSize - 1, $totalContacts - 1)
        $batchContacts = $convertedContacts[$startIndex..$endIndex]
        
        $result = Import-ContactBatch -contacts $batchContacts -batchNumber ($i + 1) -totalBatches $totalBatches
        
        $totalSuccess += $result.success
        $totalErrors += $result.errors
        $allErrors += $result.details
        
        # Small delay between batches
        if ($i -lt $totalBatches - 1) {
            Start-Sleep -Milliseconds 500
        }
    }
    
    Write-Host "`n=== Import Summary ===" -ForegroundColor Magenta
    Write-Host "Total Fetched from GHL: $($ghlContacts.Count)" -ForegroundColor White
    Write-Host "Total Successfully Imported: $totalSuccess" -ForegroundColor Green
    Write-Host "Total Errors: $totalErrors" -ForegroundColor Red
    Write-Host "Success Rate: $([math]::Round(($totalSuccess / $totalContacts) * 100, 2))%" -ForegroundColor Yellow
    
    if ($allErrors.Count -gt 0) {
        Write-Host "`nFirst 10 errors:" -ForegroundColor Red
        $allErrors | Select-Object -First 10 | ForEach-Object {
            Write-Host "  - $_" -ForegroundColor Yellow
        }
    }
    
} catch {
    Write-Host "`nImport failed!" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`nScript completed." -ForegroundColor Green
# PowerShell script to fetch from GoHighLevel and export to CSV for database import
# Usage: .\fetch-and-export-csv.ps1 -LocationId "your-location-id" -ApiKey "your-api-key"

param(
    [Parameter(Mandatory=$true)]
    [string]$LocationId,
    
    [Parameter(Mandatory=$true)]
    [string]$ApiKey
)

Write-Host "Fetching contacts from GoHighLevel and exporting to CSV..." -ForegroundColor Green
Write-Host "Location ID: $LocationId" -ForegroundColor Yellow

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

# Function to convert GHL contact to database format
function Convert-GHLContactToCSV {
    param($ghlContact)
    
    return [PSCustomObject]@{
        id = if ($ghlContact.id) { $ghlContact.id } else { "" }
        contact_id = if ($ghlContact.contactId) { $ghlContact.contactId } else { $ghlContact.id }
        first_name = if ($ghlContact.firstName) { $ghlContact.firstName } else { "" }
        last_name = if ($ghlContact.lastName) { $ghlContact.lastName } else { "" }
        email = if ($ghlContact.email) { $ghlContact.email } else { "" }
        phone = if ($ghlContact.phone) { $ghlContact.phone } else { "" }
        address1 = if ($ghlContact.address1) { $ghlContact.address1 } else { "" }
        city = if ($ghlContact.city) { $ghlContact.city } else { "" }
        state = if ($ghlContact.state) { $ghlContact.state } else { "" }
        postal_code = if ($ghlContact.postalCode) { $ghlContact.postalCode } else { "" }
        country = if ($ghlContact.country) { $ghlContact.country } else { "" }
        company_name = if ($ghlContact.companyName) { $ghlContact.companyName } else { "" }
        website = if ($ghlContact.website) { $ghlContact.website } else { "" }
        timezone = if ($ghlContact.timezone) { $ghlContact.timezone } else { "" }
        source = if ($ghlContact.source) { $ghlContact.source } else { "gohighlevel" }
        date_added = if ($ghlContact.dateAdded) { $ghlContact.dateAdded } elseif ($ghlContact.dateCreated) { $ghlContact.dateCreated } else { (Get-Date).ToString("yyyy-MM-dd HH:mm:ss") }
        date_updated = if ($ghlContact.dateUpdated) { $ghlContact.dateUpdated } elseif ($ghlContact.dateModified) { $ghlContact.dateModified } else { (Get-Date).ToString("yyyy-MM-dd HH:mm:ss") }
        tags = if ($ghlContact.tags -is [array]) { ($ghlContact.tags -join ",") } elseif ($ghlContact.tags) { $ghlContact.tags } else { "" }
        custom_fields = if ($ghlContact.customFields) { ($ghlContact.customFields | ConvertTo-Json -Compress) } elseif ($ghlContact.customField) { ($ghlContact.customField | ConvertTo-Json -Compress) } else { "" }
        sync_status = "imported"
        last_sync_at = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    }
}

try {
    # Step 1: Fetch contacts from GoHighLevel
    Write-Host "`n=== Step 1: Fetching from GoHighLevel ===" -ForegroundColor Magenta
    $ghlContacts = Get-GHLContacts -LocationId $LocationId -ApiKey $ApiKey
    Write-Host "Successfully fetched $($ghlContacts.Count) contacts from GoHighLevel" -ForegroundColor Green
    
    # Step 2: Convert to database format
    Write-Host "`n=== Step 2: Converting to database format ===" -ForegroundColor Magenta
    $csvData = @()
    $counter = 0
    
    foreach ($contact in $ghlContacts) {
        $csvData += Convert-GHLContactToCSV -ghlContact $contact
        $counter++
        
        if ($counter % 100 -eq 0) {
            Write-Host "Converted $counter of $($ghlContacts.Count) contacts..." -ForegroundColor Yellow
        }
    }
    
    Write-Host "Converted $($csvData.Count) contacts to database format" -ForegroundColor Green
    
    # Step 3: Export to CSV
    Write-Host "`n=== Step 3: Exporting to CSV ===" -ForegroundColor Magenta
    $csvPath = ".\ghl-contacts-import.csv"
    $csvData | Export-Csv -Path $csvPath -NoTypeInformation -Encoding UTF8
    
    $csvSize = [math]::Round((Get-Item $csvPath).Length / 1MB, 2)
    Write-Host "CSV export completed!" -ForegroundColor Green
    Write-Host "File: $csvPath" -ForegroundColor Cyan
    Write-Host "Size: $csvSize MB" -ForegroundColor Yellow
    Write-Host "Records: $($csvData.Count)" -ForegroundColor White
    
    # Step 4: Create SQL import instructions
    Write-Host "`n=== Step 4: Creating Import Instructions ===" -ForegroundColor Magenta
    
    $instructions = @"
# GoHighLevel Contacts Database Import Instructions

## Files Created:
- **ghl-contacts-import.csv** ($csvSize MB, $($csvData.Count) records)

## Database Connection Details:
- **Host**: ghl-1.mysql.database.azure.com
- **Port**: 3306
- **Database**: gohighlevel_sync
- **Username**: fgf1
- **Password**: Ameli@2010
- **SSL**: Required

## Import Methods:

### Method 1: MySQL Workbench (Recommended)
1. Download MySQL Workbench: https://dev.mysql.com/downloads/workbench/
2. Connect to the database using the connection details above
3. Right-click on the 'contacts' table → "Table Data Import Wizard"
4. Select the CSV file: ghl-contacts-import.csv
5. Map columns automatically (they match the database schema)
6. Import the data

### Method 2: MySQL Command Line
``````bash
mysql -h ghl-1.mysql.database.azure.com -P 3306 -u fgf1 -p --ssl-mode=REQUIRED gohighlevel_sync

LOAD DATA LOCAL INFILE 'ghl-contacts-import.csv' 
INTO TABLE contacts 
FIELDS TERMINATED BY ',' 
ENCLOSED BY '"' 
LINES TERMINATED BY '\n' 
IGNORE 1 ROWS;
``````

### Method 3: Azure Data Studio
1. Install Azure Data Studio
2. Install MySQL extension
3. Connect to the database
4. Use import wizard to load the CSV

## Post-Import Verification:
Run this query to verify the import:
``````sql
SELECT COUNT(*) as total_contacts FROM contacts;
SELECT sync_status, COUNT(*) as count FROM contacts GROUP BY sync_status;
SELECT * FROM contacts ORDER BY last_sync_at DESC LIMIT 10;
``````

## Preview of First 5 Records:
$(($csvData | Select-Object -First 5 | Format-Table -AutoSize | Out-String))

## Contact Distribution:
- Total Contacts: $($csvData.Count)
- With Email: $(($csvData | Where-Object { $_.email -ne "" }).Count)
- With Phone: $(($csvData | Where-Object { $_.phone -ne "" }).Count)
- With Company: $(($csvData | Where-Object { $_.company_name -ne "" }).Count)
- With Custom Fields: $(($csvData | Where-Object { $_.custom_fields -ne "" }).Count)

## Next Steps:
1. Import the CSV file using one of the methods above
2. Configure GoHighLevel webhook for ongoing sync:
   - Webhook URL: https://ghl-integration-dev-func.azurewebsites.net/api/webhook/ghl
   - This will sync new/updated contacts automatically

## Support:
If you encounter issues during import, check:
- SSL connection is enabled
- File encoding is UTF-8
- Column mapping matches exactly
- Database permissions are correct
"@

    $instructionsPath = ".\IMPORT_INSTRUCTIONS.md"
    $instructions | Out-File -FilePath $instructionsPath -Encoding UTF8
    
    Write-Host "Import instructions created: $instructionsPath" -ForegroundColor Cyan
    
    # Show summary
    Write-Host "`n=== IMPORT SUMMARY ===" -ForegroundColor Magenta
    Write-Host "✅ Fetched: $($ghlContacts.Count) contacts from GoHighLevel" -ForegroundColor Green
    Write-Host "✅ Converted: $($csvData.Count) records to database format" -ForegroundColor Green
    Write-Host "✅ Exported: $csvPath ($csvSize MB)" -ForegroundColor Green
    Write-Host "✅ Instructions: $instructionsPath" -ForegroundColor Green
    
    Write-Host "`n📋 Ready for database import!" -ForegroundColor Yellow
    Write-Host "Use MySQL Workbench or command line to import the CSV file." -ForegroundColor White
    
} catch {
    Write-Host "`nExport failed!" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`nScript completed." -ForegroundColor Green
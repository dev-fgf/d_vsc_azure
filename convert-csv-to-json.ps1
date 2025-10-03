# PowerShell script to convert GoHighLevel CSV to JSON for bulk import
# Usage: .\convert-csv-to-json.ps1

Write-Host "Converting GoHighLevel CSV to JSON for bulk import..." -ForegroundColor Green

# Read the CSV file
$csvPath = "D:\d_vsc_azure\contacts_sample.csv"
$jsonPath = "D:\d_vsc_azure\azure-ghl-integration\contacts-import.json"

if (-not (Test-Path $csvPath)) {
    Write-Host "Error: CSV file not found at $csvPath" -ForegroundColor Red
    exit 1
}

# Import CSV data
$contacts = Import-Csv -Path $csvPath

Write-Host "Found $($contacts.Count) contacts in CSV file" -ForegroundColor Yellow

# Convert to the format expected by the bulk import API
$importData = @{
    contacts = @()
}

foreach ($contact in $contacts) {
    # Parse custom fields JSON if it exists
    $customFields = $null
    if ($contact.customFields -and $contact.customFields -ne "[]" -and $contact.customFields.Trim() -ne "") {
        try {
            $customFields = $contact.customFields | ConvertFrom-Json
        } catch {
            Write-Warning "Could not parse custom fields for contact $($contact.id): $($contact.customFields)"
        }
    }
    
    # Create contact object with all fields mapped
    $contactObj = @{
        id = $contact.id
        contactId = $contact.contactId
        firstName = $contact.firstName
        lastName = $contact.lastName
        email = $contact.email
        phone = $contact.phone
        address1 = $contact.address1
        city = $contact.city
        state = $contact.state
        postalCode = $contact.postalCode
        country = $contact.country
        companyName = $contact.companyName
        website = $contact.website
        timezone = $contact.timezone
        source = $contact.source
        dateAdded = $contact.dateAdded
        dateUpdated = $contact.dateUpdated
        tags = $contact.tags
        customFields = $customFields
    }
    
    $importData.contacts += $contactObj
}

# Convert to JSON
$jsonData = $importData | ConvertTo-Json -Depth 10 -Compress

# Save to file
$jsonData | Out-File -FilePath $jsonPath -Encoding UTF8

Write-Host "Converted $($importData.contacts.Count) contacts to JSON" -ForegroundColor Green
Write-Host "JSON file saved to: $jsonPath" -ForegroundColor Cyan
Write-Host "File size: $([math]::Round((Get-Item $jsonPath).Length / 1MB, 2)) MB" -ForegroundColor Yellow

# Show first few contacts as preview
Write-Host "`nFirst 3 contacts preview:" -ForegroundColor Magenta
$preview = $importData.contacts | Select-Object -First 3 | ForEach-Object {
    "$($_.firstName) $($_.lastName) ($($_.email)) - $($_.companyName)"
}
$preview | ForEach-Object { Write-Host "  $_" -ForegroundColor White }

Write-Host "`nReady for bulk import! Use this file with the import endpoint." -ForegroundColor Green
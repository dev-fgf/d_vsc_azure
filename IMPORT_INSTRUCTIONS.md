# GoHighLevel Contacts Database Import Instructions

## Files Created:
- **ghl-contacts-import.csv** (1.18 MB, 2555 records)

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
```bash
mysql -h ghl-1.mysql.database.azure.com -P 3306 -u fgf1 -p --ssl-mode=REQUIRED gohighlevel_sync

LOAD DATA LOCAL INFILE 'ghl-contacts-import.csv' 
INTO TABLE contacts 
FIELDS TERMINATED BY ',' 
ENCLOSED BY '"' 
LINES TERMINATED BY '\n' 
IGNORE 1 ROWS;
```

### Method 3: Azure Data Studio
1. Install Azure Data Studio
2. Install MySQL extension
3. Connect to the database
4. Use import wizard to load the CSV

## Post-Import Verification:
Run this query to verify the import:
```sql
SELECT COUNT(*) as total_contacts FROM contacts;
SELECT sync_status, COUNT(*) as count FROM contacts GROUP BY sync_status;
SELECT * FROM contacts ORDER BY last_sync_at DESC LIMIT 10;
```

## Preview of First 5 Records:

id                   contact_id           first_name last_name email                           phone         address1 city state postal_code
--                   ----------           ---------- --------- -----                           -----         -------- ---- ----- -----------
nqZSZF8c4mT6d5I4Rt8t nqZSZF8c4mT6d5I4Rt8t arun       luther    arun@genesisinnovations.co.uk   +447845289670                     
th1Lly5urGjgB3ExlgyU th1Lly5urGjgB3ExlgyU firouza    iskhakova f.iskhakova@infinbank.com       +447802566877                     
0YS3vuOZufUnEEWLBkXY 0YS3vuOZufUnEEWLBkXY conrad     baker     conrad.baker@nomura.com                                           
XLM2plxdYbishkFnuvf3 XLM2plxdYbishkFnuvf3 luc        marchand  lucmarch@countryriskcompany.com +447950320663                     
Vof84AfiahInuGLaPLGf Vof84AfiahInuGLaPLGf siddharth  bansal    siddharth.bansal@citi.com                                         



## Contact Distribution:
- Total Contacts: 2555
- With Email: 2542
- With Phone: 293
- With Company: 1859
- With Custom Fields: 2186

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

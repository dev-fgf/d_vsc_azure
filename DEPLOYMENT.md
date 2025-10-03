# Deployment Guide

This guide walks you through deploying the GoHighLevel Azure MySQL integration to production.

## 📋 Pre-deployment Checklist

- [ ] Azure subscription with appropriate permissions
- [ ] Azure CLI installed and authenticated
- [ ] Azure Developer CLI (azd) installed
- [ ] Node.js 18+ installed
- [ ] GoHighLevel webhook secret obtained
- [ ] Strong MySQL admin password generated

## 🚀 Step-by-Step Deployment

### 1. Prepare Environment

```powershell
# Clone the project
cd d:\d_vsc_azure\azure-ghl-integration

# Install dependencies
npm install

# Login to Azure
az login
azd auth login
```

### 2. Configure Parameters

Edit `infra/main.parameters.json`:

```json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
  "contentVersion": "1.0.0.0",
  "parameters": {
    "environment": {
      "value": "prod"
    },
    "location": {
      "value": "East US"
    },
    "projectName": {
      "value": "ghl-integration"
    },
    "mysqlAdminUsername": {
      "value": "ghladmin"
    },
    "mysqlAdminPassword": {
      "value": "YourSecurePassword123!"
    },
    "ghlWebhookSecret": {
      "value": "your-actual-ghl-webhook-secret"
    }
  }
}
```

### 3. Validate Infrastructure

```powershell
# Validate Bicep template
az deployment group validate \
  --resource-group your-resource-group \
  --template-file infra/main.bicep \
  --parameters @infra/main.parameters.json
```

### 4. Deploy Infrastructure

```powershell
# Initialize Azure Developer CLI project
azd init

# Deploy everything
azd up
```

This will:
- Create Azure resources (Function App, MySQL, Key Vault, etc.)
- Deploy the function code
- Configure application settings

### 5. Setup Database Schema

```powershell
# Connect to MySQL and create schema
mysql -h ghl-1.mysql.database.azure.com -u ghladmin -p gohighlevel_sync

# Run the schema creation script
mysql -h ghl-1.mysql.database.azure.com -u ghladmin -p gohighlevel_sync < sql/create-contacts-table.sql
```

### 6. Configure GoHighLevel Webhook

1. Log into GoHighLevel
2. Go to Settings → Integrations → Webhooks
3. Create new webhook:
   - **URL**: `https://ghl-integration-prod-func.azurewebsites.net/api/webhook/ghl`
   - **Events**: Contact Created, Contact Updated, Contact Deleted
   - **Secret**: Use the same secret from parameters file

### 7. Test Deployment

```powershell
# Test health endpoint
curl https://ghl-integration-prod-func.azurewebsites.net/api/health

# Expected response:
# {"status":"healthy","timestamp":"2025-10-01T...","version":"1.0.0"}
```

### 8. Verify Database Connection

```sql
-- Connect to database
mysql -h ghl-1.mysql.database.azure.com -u ghladmin -p gohighlevel_sync

-- Check table structure
DESCRIBE contacts;

-- Check if tables exist
SHOW TABLES;

-- Test views
SELECT * FROM active_contacts LIMIT 5;
```

## 🔍 Post-Deployment Verification

### 1. Function App Health

```powershell
# Check function app status
az functionapp show --name ghl-integration-prod-func --resource-group your-rg --query "state"

# View recent logs
az functionapp logs tail --name ghl-integration-prod-func --resource-group your-rg
```

### 2. Test Webhook Processing

Create a test contact in GoHighLevel and verify:

```sql
-- Check if webhook was processed
SELECT * FROM contacts WHERE sync_status = 'synced' ORDER BY created_at DESC LIMIT 5;

-- Check for any errors
SELECT * FROM contacts_with_errors;
```

### 3. Monitor Application Insights

1. Go to Azure Portal
2. Navigate to Application Insights resource
3. Check:
   - Request success rate
   - Response times
   - Error rates
   - Custom telemetry

## 🛠️ Configuration Updates

### Update Application Settings

```powershell
# Update function app settings
az functionapp config appsettings set \
  --name ghl-integration-prod-func \
  --resource-group your-rg \
  --settings "NEW_SETTING=value"
```

### Update Secrets in Key Vault

```powershell
# Update webhook secret
az keyvault secret set \
  --vault-name ghl-integration-prod-kv \
  --name ghl-webhook-secret \
  --value "new-webhook-secret"
```

## 📊 Monitoring Setup

### Set Up Alerts

```powershell
# Create alert for function failures
az monitor metrics alert create \
  --name "Function App Errors" \
  --resource-group your-rg \
  --scopes /subscriptions/{subscription-id}/resourceGroups/{rg}/providers/Microsoft.Web/sites/ghl-integration-prod-func \
  --condition "count Http5xx > 5" \
  --description "Alert when function app has more than 5 server errors"
```

### Application Insights Queries

```kusto
// Recent webhook requests
requests
| where timestamp > ago(1h)
| where name contains "ghl-webhook"
| project timestamp, resultCode, duration, url

// Error analysis
exceptions
| where timestamp > ago(24h)
| summarize count() by type, outerMessage
| order by count_ desc

// Performance metrics
requests
| where timestamp > ago(1h)
| summarize avg(duration), count() by bin(timestamp, 5m)
| render timechart
```

## 🔧 Troubleshooting

### Common Deployment Issues

1. **Resource name conflicts**
   ```powershell
   # Check existing resources
   az resource list --resource-group your-rg --output table
   ```

2. **Permission issues**
   ```powershell
   # Check your role assignments
   az role assignment list --assignee $(az account show --query user.name -o tsv)
   ```

3. **Quota limitations**
   ```powershell
   # Check compute quotas
   az vm list-usage --location "East US" --output table
   ```

### Database Connection Issues

1. **Firewall rules**
   ```powershell
   # List firewall rules
   az mysql flexible-server firewall-rule list \
     --server-name ghl-1 \
     --resource-group your-rg
   ```

2. **SSL certificate issues**
   ```bash
   # Download MySQL SSL certificate
   wget https://dl.cacerts.digicert.com/DigiCertGlobalRootCA.crt.pem
   ```

### Function App Issues

1. **Check deployment status**
   ```powershell
   az functionapp deployment list-publishing-profiles \
     --name ghl-integration-prod-func \
     --resource-group your-rg
   ```

2. **View streaming logs**
   ```powershell
   az functionapp log tail \
     --name ghl-integration-prod-func \
     --resource-group your-rg
   ```

## 🔄 Updates and Maintenance

### Code Deployment

```powershell
# Deploy only code changes
azd deploy

# Or deploy specific service
azd deploy api
```

### Infrastructure Updates

```powershell
# Update infrastructure only
azd provision

# Preview changes
azd provision --preview
```

### Database Maintenance

```sql
-- Check database size
SELECT 
    table_schema AS 'Database',
    ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS 'Size (MB)'
FROM information_schema.tables 
WHERE table_schema = 'gohighlevel_sync'
GROUP BY table_schema;

-- Optimize tables
OPTIMIZE TABLE contacts;

-- Check sync statistics
SELECT 
    sync_status,
    COUNT(*) as count,
    MIN(last_sync_at) as oldest_sync,
    MAX(last_sync_at) as newest_sync
FROM contacts 
GROUP BY sync_status;
```

## 📈 Scaling Considerations

### Function App Scaling

- **Consumption Plan**: Auto-scales based on demand
- **Premium Plan**: For predictable scaling and VNet integration
- **Dedicated Plan**: For high-throughput scenarios

### Database Scaling

```powershell
# Scale MySQL compute
az mysql flexible-server update \
  --name ghl-1 \
  --resource-group your-rg \
  --sku-name Standard_B2s

# Scale storage
az mysql flexible-server update \
  --name ghl-1 \
  --resource-group your-rg \
  --storage-size 32
```

## 🔐 Security Hardening

### Network Security

```powershell
# Restrict Function App access
az functionapp config access-restriction add \
  --name ghl-integration-prod-func \
  --resource-group your-rg \
  --rule-name "GoHighLevel" \
  --action Allow \
  --ip-address "ghl-ip-range" \
  --priority 100
```

### Key Vault Security

```powershell
# Enable audit logging
az monitor diagnostic-settings create \
  --name "KeyVault-Audit" \
  --resource /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.KeyVault/vaults/ghl-integration-prod-kv \
  --workspace /subscriptions/{sub}/resourceGroups/{rg}/providers/Microsoft.OperationalInsights/workspaces/{workspace} \
  --logs '[{"category":"AuditEvent","enabled":true}]'
```

## ✅ Production Checklist

- [ ] All resources deployed successfully
- [ ] Database schema created
- [ ] GoHighLevel webhook configured
- [ ] Health check endpoint responding
- [ ] Test webhook processed successfully
- [ ] Application Insights monitoring active
- [ ] Alerts configured
- [ ] Security settings reviewed
- [ ] Backup strategy in place
- [ ] Documentation updated

## 📞 Support

For deployment issues:

1. Check Azure service health
2. Review Application Insights logs
3. Verify configuration parameters
4. Test individual components
5. Contact Azure support if needed

Remember to keep your webhook secrets secure and rotate them regularly!
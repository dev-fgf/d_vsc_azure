# GoHighLevel to Azure MySQL Integration

This project provides a robust, event-driven integration between GoHighLevel CRM and Azure Database for MySQL. It uses Azure Functions to process webhook events from GoHighLevel and synchronizes contact data to your Azure MySQL database in real-time.

## 🏗️ Architecture

```
GoHighLevel → Webhook → Azure Function → Azure MySQL Database
                ↓
            Azure Key Vault (secrets)
                ↓
        Application Insights (monitoring)
```

## 📋 Features

- **Real-time sync**: Processes GoHighLevel webhook events instantly
- **Secure authentication**: Validates webhook signatures for security
- **Error handling**: Comprehensive error handling with retry logic
- **Monitoring**: Full observability with Application Insights
- **Scalable**: Azure Functions consumption plan auto-scales
- **Secure**: Credentials stored in Azure Key Vault

## 🚀 Quick Start

### Prerequisites

- Azure subscription
- Node.js 18+ 
- Azure CLI
- Azure Developer CLI (azd)
- GoHighLevel account with webhook access

### 1. Clone and Setup

```powershell
cd d:\d_vsc_azure\azure-ghl-integration
npm install
```

### 2. Configure Environment

Update `infra/main.parameters.json` with your values:

```json
{
  "mysqlAdminPassword": { "value": "YourSecurePassword123!" },
  "ghlWebhookSecret": { "value": "your-ghl-webhook-secret" }
}
```

### 3. Deploy to Azure

```powershell
azd auth login
azd up
```

### 4. Setup Database Schema

Connect to your MySQL database and run:

```powershell
mysql -h ghl-1.mysql.database.azure.com -u ghladmin -p gohighlevel_sync < sql/create-contacts-table.sql
```

### 5. Configure GoHighLevel Webhook

In GoHighLevel, add a webhook with:
- **URL**: `https://your-function-app.azurewebsites.net/api/webhook/ghl`
- **Events**: Contact Created, Contact Updated, Contact Deleted
- **Secret**: Use the same secret from your parameters

## 📊 Database Schema

The contacts table includes all fields from your GoHighLevel CSV:

| Field | Type | Description |
|-------|------|-------------|
| id | VARCHAR(255) | GoHighLevel contact ID (Primary Key) |
| first_name | VARCHAR(100) | Contact first name |
| last_name | VARCHAR(100) | Contact last name |
| email | VARCHAR(255) | Primary email address |
| phone | VARCHAR(50) | Primary phone number |
| company_name | VARCHAR(255) | Company name |
| tags | TEXT | Comma-separated tags |
| custom_fields | JSON | Custom field data |
| sync_status | ENUM | Sync tracking (pending/synced/error) |
| ... | ... | All other CSV fields |

## 🔧 Configuration

### Environment Variables

```bash
# Database Configuration
MYSQL_HOST=ghl-1.mysql.database.azure.com
MYSQL_DATABASE=gohighlevel_sync
MYSQL_USERNAME=ghladmin
MYSQL_PASSWORD=stored-in-keyvault

# Security
GHL_WEBHOOK_SECRET=your-webhook-secret
KEY_VAULT_URL=https://your-keyvault.vault.azure.net/

# Azure Functions
FUNCTIONS_WORKER_RUNTIME=node
FUNCTIONS_EXTENSION_VERSION=~4
```

### Local Development

1. Copy `local.settings.json.example` to `local.settings.json`
2. Update with your development values
3. Start the function: `func start`

## 🧪 Testing

### Run Tests

```powershell
npm test
```

### Test Webhook Locally

```powershell
# Start function locally
func start

# Send test webhook
curl -X POST http://localhost:7071/api/webhook/ghl \
  -H "Content-Type: application/json" \
  -H "x-ghl-signature: sha256=test" \
  -H "x-ghl-timestamp: $(date +%s)" \
  -d @tests/sample-webhook.json
```

### Health Check

```
GET https://your-function-app.azurewebsites.net/api/health
```

## 📈 Monitoring

### Application Insights

- View real-time metrics in Azure Portal
- Track webhook processing success/failure rates
- Monitor database connection health
- Set up alerts for errors

### Key Metrics

- Webhook processing time
- Database operation success rate
- Error rates and types
- Throughput (webhooks/minute)

## 🔐 Security

### Webhook Security

- HMAC-SHA256 signature validation
- Timestamp verification (prevents replay attacks)
- HTTPS-only endpoints

### Azure Security

- System-assigned managed identity
- Key Vault for secret storage
- Network security groups
- TLS 1.2 minimum

## 🚨 Error Handling

### Webhook Errors

- Invalid signatures return 401
- Malformed JSON returns 400
- Processing errors return 500

### Database Errors

- Connection failures trigger retries
- Failed syncs are logged with error details
- Sync status tracked per contact

### Monitoring Errors

```sql
-- View contacts with sync errors
SELECT * FROM contacts_with_errors;

-- Check sync status distribution
SELECT sync_status, COUNT(*) FROM contacts GROUP BY sync_status;
```

## 📋 API Endpoints

### Webhook Handler
```
POST /api/webhook/ghl
Headers:
  - x-ghl-signature: sha256=...
  - x-ghl-timestamp: 1635724800
Body: GoHighLevel webhook payload
```

### Health Check
```
GET /api/health
Response: { "status": "healthy", "timestamp": "..." }
```

### Manual Sync
```
POST /api/sync/manual
Body: { "contactId": "contact-id" }
```

## 🔄 Event Types Supported

| GoHighLevel Event | Action | Description |
|------------------|--------|-------------|
| ContactCreate | INSERT | New contact added |
| ContactUpdate | UPSERT | Contact modified |
| ContactDelete | DELETE | Contact removed |

## 📊 Sample Data

Based on your CSV structure, here's a sample contact:

```json
{
  "id": "0YS3vuOZufUnEEWLBkXY",
  "firstName": "conrad",
  "lastName": "baker",
  "email": "conrad.baker@nomura.com",
  "companyName": "Nomura",
  "country": "GB",
  "timezone": "Europe/London",
  "source": "sign up form - newsletter",
  "tags": "lead, newsletter, approve",
  "customFields": [
    {
      "id": "plEiWvKT9nwGZgmtbYL1",
      "value": "Managing Director"
    }
  ]
}
```

## 🛠️ Troubleshooting

### Common Issues

1. **Webhook signature validation fails**
   - Verify webhook secret matches in both GHL and Azure
   - Check timestamp is recent (within 5 minutes)

2. **Database connection errors**
   - Verify firewall rules allow Azure services
   - Check credentials in Key Vault

3. **Function app not receiving webhooks**
   - Verify GoHighLevel webhook URL is correct
   - Check function app is running and healthy

### Debug Commands

```powershell
# Check function logs
az functionapp logs tail --name your-function-app --resource-group your-rg

# Test database connection
mysql -h ghl-1.mysql.database.azure.com -u ghladmin -p

# Validate Bicep template
az deployment group validate --resource-group your-rg --template-file infra/main.bicep
```

## 🚀 Deployment

### Production Deployment

1. Create production parameters file
2. Deploy infrastructure: `azd provision`
3. Deploy application: `azd deploy`
4. Run database scripts
5. Configure GoHighLevel webhooks
6. Test end-to-end flow

### CI/CD Pipeline

The project includes GitHub Actions workflow for automated deployment:

```yaml
# .github/workflows/azure-dev.yml
name: Azure Dev
on: [push]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: azure/azure-dev-action@v0.4.0
```

## 📚 Additional Resources

- [Azure Functions Documentation](https://docs.microsoft.com/azure/azure-functions/)
- [Azure Database for MySQL](https://docs.microsoft.com/azure/mysql/)
- [GoHighLevel API Documentation](https://highlevel.stoplight.io/)
- [Azure Developer CLI](https://docs.microsoft.com/azure/developer/azure-developer-cli/)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.
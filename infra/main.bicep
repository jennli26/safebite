// Azure resources for SafeBite, chosen to stay within free allowances:
//   web app   Static Web Apps (Free plan)
//   backend   Container Apps, scaled to zero when idle
//   database  Cosmos DB free tier, capped at the free throughput
//
// Deployed by infra/setup.sh. No passwords: the backend and GitHub Actions each
// sign in with their own managed identity.

@description('Region for the backend.')
param location string = resourceGroup().location

@description('Region for the database.')
param databaseLocation string = resourceGroup().location

@description('Region for the web app. Static Web Apps supports only a few.')
@allowed(['westus2', 'centralus', 'eastus2', 'westeurope', 'eastasia'])
param webLocation string = 'westus2'

@description('Backend container image, for example ghcr.io/owner/safebite-server:latest.')
param image string

@description('Entra object ID of the person who may browse the data in the portal.')
param ownerObjectId string

@description('Entra application ID for admin sign-in. Empty keeps admin endpoints closed.')
param entraClientId string = ''

@description('Comma-separated Entra object IDs of SafeBite admins.')
param adminObjectIds string = ''

@description('GitHub Actions token subjects allowed to deploy.')
param githubSubjects array

var suffix = uniqueString(resourceGroup().id)
var databaseName = 'safebite'
var contributorRoleId = 'b24988ac-6180-42a0-ab88-20f7382dd24c'

// --- Identities ---------------------------------------------------------------

resource appIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'safebite-app-${suffix}'
  location: location
}

resource deployIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'safebite-deploy-${suffix}'
  location: location
}

// Azure rejects parallel changes to one identity's credentials.
@batchSize(1)
resource githubCredentials 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = [
  for (subject, i) in githubSubjects: {
    parent: deployIdentity
    name: 'github-${i}'
    properties: {
      issuer: 'https://token.actions.githubusercontent.com'
      subject: subject
      audiences: ['api://AzureADTokenExchange']
    }
  }
]

// Lets GitHub Actions deploy to this resource group and nothing else.
resource deployRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(resourceGroup().id, deployIdentity.id, contributorRoleId)
  properties: {
    principalId: deployIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', contributorRoleId)
  }
}

// --- Database -------------------------------------------------------------------

// The free tier covers 1,000 RU/s and 25 GB for the life of the account. It can only
// be turned on when the account is created, for one account per subscription.
resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'safebite-db-${suffix}'
  location: databaseLocation
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    // Azure refuses anything that would go past the free throughput.
    capacity: {
      totalThroughputLimit: 1000
    }
    locations: [
      {
        locationName: databaseLocation
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
    consistencyPolicy: {
      defaultConsistencyLevel: 'Session'
    }
    // No keys: everyone signs in with Entra and needs a role below.
    disableLocalAuth: true
    minimalTlsVersion: 'Tls12'
    backupPolicy: {
      type: 'Periodic'
      periodicModeProperties: {
        // Two copies are free.
        backupIntervalInMinutes: 1440
        backupRetentionIntervalInHours: 48
        backupStorageRedundancy: 'Local'
      }
    }
  }
}

resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  parent: cosmos
  name: databaseName
  properties: {
    resource: {
      id: databaseName
    }
    // Shared by all the containers.
    options: {
      throughput: 1000
    }
  }
}

// Keep in step with CONTAINERS in server/store/cosmos.ts.
var containers = [
  { name: 'reference', partitionKey: '/kind' }
  { name: 'profiles', partitionKey: '/id' }
  { name: 'products', partitionKey: '/id' }
  { name: 'checks', partitionKey: '/id' }
]

resource databaseContainers 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = [
  for item in containers: {
    parent: database
    name: item.name
    properties: {
      resource: {
        id: item.name
        partitionKey: {
          paths: [item.partitionKey]
          kind: 'Hash'
        }
      }
    }
  }
]

// Built-in role that can read and write items, but not change the account.
var dataContributorRoleId = '00000000-0000-0000-0000-000000000002'

resource appDataRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-05-15' = {
  parent: cosmos
  name: guid(cosmos.id, appIdentity.id, dataContributorRoleId)
  properties: {
    principalId: appIdentity.properties.principalId
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/${dataContributorRoleId}'
    scope: cosmos.id
  }
}

resource ownerDataRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-05-15' = {
  parent: cosmos
  name: guid(cosmos.id, ownerObjectId, dataContributorRoleId)
  properties: {
    principalId: ownerObjectId
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/${dataContributorRoleId}'
    scope: cosmos.id
  }
}

// --- Web app --------------------------------------------------------------------

resource web 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'safebite-web'
  location: webLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {}
}

// --- Backend --------------------------------------------------------------------

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'safebite-env'
  location: location
  properties: {
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'safebite-api'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${appIdentity.id}': {}
    }
  }
  properties: {
    managedEnvironmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 4000
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'api'
          image: image
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            { name: 'PORT', value: '4000' }
            { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
            { name: 'COSMOS_DATABASE', value: databaseName }
            { name: 'AZURE_CLIENT_ID', value: appIdentity.properties.clientId }
            { name: 'ALLOWED_ORIGINS', value: 'https://${web.properties.defaultHostname}' }
            { name: 'ENTRA_TENANT_ID', value: tenant().tenantId }
            { name: 'ENTRA_CLIENT_ID', value: entraClientId }
            { name: 'ADMIN_OBJECT_IDS', value: adminObjectIds }
          ]
        }
      ]
      // One small instance at most, so heavy traffic slows down rather than costs more.
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
  dependsOn: [databaseContainers, appDataRole]
}

output deployClientId string = deployIdentity.properties.clientId
output apiUrl string = 'https://${api.properties.configuration.ingress.fqdn}'
output webUrl string = 'https://${web.properties.defaultHostname}'

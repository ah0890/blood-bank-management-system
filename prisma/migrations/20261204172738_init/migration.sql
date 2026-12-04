-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STAFF',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userAgent" TEXT,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Donor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "publicDisplayName" TEXT,
    "bloodGroup" TEXT NOT NULL,
    "gender" TEXT,
    "dateOfBirth" DATETIME NOT NULL,
    "phone" TEXT NOT NULL,
    "whatsapp" TEXT,
    "email" TEXT,
    "city" TEXT NOT NULL,
    "cityKey" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "areaKey" TEXT NOT NULL,
    "address" TEXT,
    "latitude" REAL,
    "longitude" REAL,
    "lastDonationAt" DATETIME,
    "medicalNotes" TEXT,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "publicConsent" BOOLEAN NOT NULL DEFAULT false,
    "consentGivenAt" DATETIME,
    "consentWithdrawnAt" DATETIME,
    "archivedAt" DATETIME,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Donor_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AdminUser" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Donation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "donorId" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "donatedAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "submissionKey" TEXT NOT NULL,
    "recordedById" TEXT,
    "voidedAt" DATETIME,
    "voidReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Donation_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "Donor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Donation_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "AdminUser" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryUnit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bagId" TEXT NOT NULL,
    "donationId" TEXT NOT NULL,
    "donorId" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "collectedAt" DATETIME NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "volumeMl" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "statusChangedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "statusNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InventoryUnit_donationId_fkey" FOREIGN KEY ("donationId") REFERENCES "Donation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InventoryUnit_donorId_fkey" FOREIGN KEY ("donorId") REFERENCES "Donor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InventoryEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "unitId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "stockDelta" INTEGER NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "effectiveAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "issuanceId" TEXT,
    "note" TEXT,
    CONSTRAINT "InventoryEvent_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "InventoryUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InventoryEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AdminUser" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodIssuance" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "patientName" TEXT NOT NULL,
    "hospital" TEXT NOT NULL,
    "bloodGroup" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "unitsRequested" INTEGER NOT NULL,
    "issuedAt" DATETIME NOT NULL,
    "purpose" TEXT NOT NULL,
    "externalReference" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "submissionKey" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "reversedAt" DATETIME,
    "reversedById" TEXT,
    "reversalReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BloodIssuance_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "AdminUser" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "BloodIssuance_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "AdminUser" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IssuanceAllocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "issuanceId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "activeUnitId" TEXT,
    "releasedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IssuanceAllocation_issuanceId_fkey" FOREIGN KEY ("issuanceId") REFERENCES "BloodIssuance" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "IssuanceAllocation_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "InventoryUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "IssuanceAllocation_activeUnitId_fkey" FOREIGN KEY ("activeUnitId") REFERENCES "InventoryUnit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodBankSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "donationIntervalDays" INTEGER NOT NULL DEFAULT 90,
    "nearExpiryDays" INTEGER NOT NULL DEFAULT 7,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "publicResultLimit" INTEGER NOT NULL DEFAULT 20,
    "publicSearchRadiusKm" INTEGER NOT NULL DEFAULT 50,
    "minDonorAge" INTEGER NOT NULL DEFAULT 18,
    "maxDonorAge" INTEGER NOT NULL DEFAULT 65,
    "updatedAt" DATETIME NOT NULL,
    "updatedById" TEXT
);

-- CreateTable
CREATE TABLE "LowStockThreshold" (
    "bloodGroup" TEXT NOT NULL PRIMARY KEY,
    "minUnits" INTEGER NOT NULL DEFAULT 5,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ComponentPolicy" (
    "component" TEXT NOT NULL PRIMARY KEY,
    "shelfLifeDays" INTEGER NOT NULL,
    "defaultVolumeMl" INTEGER,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AdminUser" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "windowStart" DATETIME NOT NULL,
    "count" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "Donor_bloodGroup_isAvailable_publicConsent_archivedAt_idx" ON "Donor"("bloodGroup", "isAvailable", "publicConsent", "archivedAt");

-- CreateIndex
CREATE INDEX "Donor_cityKey_areaKey_idx" ON "Donor"("cityKey", "areaKey");

-- CreateIndex
CREATE INDEX "Donor_phone_idx" ON "Donor"("phone");

-- CreateIndex
CREATE INDEX "Donor_fullName_idx" ON "Donor"("fullName");

-- CreateIndex
CREATE INDEX "Donor_lastDonationAt_idx" ON "Donor"("lastDonationAt");

-- CreateIndex
CREATE UNIQUE INDEX "Donation_reference_key" ON "Donation"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Donation_submissionKey_key" ON "Donation"("submissionKey");

-- CreateIndex
CREATE INDEX "Donation_donorId_donatedAt_idx" ON "Donation"("donorId", "donatedAt");

-- CreateIndex
CREATE INDEX "Donation_donatedAt_idx" ON "Donation"("donatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryUnit_bagId_key" ON "InventoryUnit"("bagId");

-- CreateIndex
CREATE INDEX "InventoryUnit_bloodGroup_component_status_expiresAt_idx" ON "InventoryUnit"("bloodGroup", "component", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "InventoryUnit_status_expiresAt_idx" ON "InventoryUnit"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "InventoryUnit_donationId_idx" ON "InventoryUnit"("donationId");

-- CreateIndex
CREATE INDEX "InventoryEvent_effectiveAt_idx" ON "InventoryEvent"("effectiveAt");

-- CreateIndex
CREATE INDEX "InventoryEvent_unitId_idx" ON "InventoryEvent"("unitId");

-- CreateIndex
CREATE INDEX "InventoryEvent_type_effectiveAt_idx" ON "InventoryEvent"("type", "effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "BloodIssuance_reference_key" ON "BloodIssuance"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "BloodIssuance_submissionKey_key" ON "BloodIssuance"("submissionKey");

-- CreateIndex
CREATE INDEX "BloodIssuance_issuedAt_idx" ON "BloodIssuance"("issuedAt");

-- CreateIndex
CREATE INDEX "BloodIssuance_bloodGroup_component_idx" ON "BloodIssuance"("bloodGroup", "component");

-- CreateIndex
CREATE INDEX "BloodIssuance_status_idx" ON "BloodIssuance"("status");

-- CreateIndex
CREATE UNIQUE INDEX "IssuanceAllocation_activeUnitId_key" ON "IssuanceAllocation"("activeUnitId");

-- CreateIndex
CREATE INDEX "IssuanceAllocation_unitId_idx" ON "IssuanceAllocation"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "IssuanceAllocation_issuanceId_unitId_key" ON "IssuanceAllocation"("issuanceId", "unitId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "RateLimitBucket_updatedAt_idx" ON "RateLimitBucket"("updatedAt");

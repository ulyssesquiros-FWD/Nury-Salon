param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,
  [string]$TargetDatabase = "nurys_salon_restore_verify",
  [string]$ContainerName = "nurys_salon_mysql",
  [string]$ReceiptsArchive = "",
  [string]$ReceiptsRestoreDir = ""
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "No se encontró el archivo de respaldo: $BackupFile"
}

if ($TargetDatabase -notmatch "^[a-zA-Z0-9_]+$") {
  throw "Nombre de base destino inválido."
}

# Verificar integridad SHA-256 antes de restaurar
$HashFile = "${BackupFile}.sha256"
if (Test-Path $HashFile) {
  $ExpectedHash = ((Get-Content -Path $HashFile -Raw).Trim() -split "\s+")[0].ToLowerInvariant()
  $ActualHash = (Get-FileHash -Path $BackupFile -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($ExpectedHash -ne $ActualHash) {
    throw "Fallo de integridad SHA-256 para '$BackupFile'. Esperado=$ExpectedHash, Actual=$ActualHash"
  }
  Write-Output "[RESTORE] Integridad SHA-256 verificada correctamente ($ActualHash)."
}

$EnvPath = Join-Path (Split-Path $PSScriptRoot -Parent) ".env"
if (Test-Path $EnvPath) {
  Get-Content $EnvPath | ForEach-Object {
    if ($_ -match "^\s*([^#][^=]+)=(.*)$") {
      [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), "Process")
    }
  }
}

$RootPassword = $env:MYSQL_ROOT_PASSWORD
if (-not $RootPassword) {
  throw "Define MYSQL_ROOT_PASSWORD en .env antes de restaurar."
}

$TempDir = Join-Path $env:TEMP ("nurys-restore-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null

$CryptoScript = Join-Path $PSScriptRoot "backup-crypto.js"

try {
  $WorkBackupFile = $BackupFile
  if ($BackupFile.EndsWith(".enc")) {
    if (-not $env:BACKUP_ENCRYPTION_KEY) {
      throw "Define BACKUP_ENCRYPTION_KEY en el entorno para descifrar '$BackupFile'."
    }
    $DecryptedArchive = Join-Path $TempDir "decrypted-db.zip"
    node $CryptoScript decrypt $BackupFile $DecryptedArchive
    if ($LASTEXITCODE -ne 0) {
      throw "Falló el descifrado/autenticación AES-256-GCM del respaldo '$BackupFile'."
    }
    Write-Output "[RESTORE] Autenticidad AES-256-GCM verificada y respaldo descifrado."
    $WorkBackupFile = $DecryptedArchive
  }

  $SqlPath = $WorkBackupFile
  if ($WorkBackupFile.EndsWith(".zip")) {
    Expand-Archive -Path $WorkBackupFile -DestinationPath $TempDir -Force
    $Extracted = Get-ChildItem -Path $TempDir -Filter "*.sql" | Select-Object -First 1
    if (-not $Extracted) {
      throw "El archivo zip no contiene un respaldo .sql."
    }
    $SqlPath = $Extracted.FullName
  }

  $Content = Get-Content -Path $SqlPath -Raw -Encoding UTF8
  $Content = $Content -replace "CREATE DATABASE /\*!32312 IF NOT EXISTS\*/ ``[^``]+``", "CREATE DATABASE /*!32312 IF NOT EXISTS*/ ``$TargetDatabase``"
  $Content = $Content -replace "USE ``[^``]+``;", "USE ``$TargetDatabase``;"
  $PreparedSql = Join-Path $TempDir "prepared.sql"
  [System.IO.File]::WriteAllText($PreparedSql, $Content, [System.Text.UTF8Encoding]::new($false))

  Write-Output "[RESTORE] Preparando base '$TargetDatabase'..."
  $CreateDbSql = "CREATE DATABASE IF NOT EXISTS $TargetDatabase CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  docker exec -e "MYSQL_PWD=$RootPassword" $ContainerName mysql -u root -e $CreateDbSql

  if ($LASTEXITCODE -ne 0) {
    throw "No se pudo crear la base destino '$TargetDatabase'."
  }

  Write-Output "[RESTORE] Restaurando datos desde $BackupFile..."
  Get-Content -Path $PreparedSql -Raw -Encoding UTF8 | docker exec -i -e "MYSQL_PWD=$RootPassword" $ContainerName `
    mysql -u root $TargetDatabase

  if ($LASTEXITCODE -ne 0) {
    throw "Falló la restauración en MySQL."
  }

  if ($ReceiptsArchive -and (Test-Path $ReceiptsArchive)) {
    $RecHashFile = "${ReceiptsArchive}.sha256"
    if (Test-Path $RecHashFile) {
      $ExpRec = ((Get-Content -Path $RecHashFile -Raw).Trim() -split "\s+")[0].ToLowerInvariant()
      $ActRec = (Get-FileHash -Path $ReceiptsArchive -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($ExpRec -ne $ActRec) {
        throw "Fallo de integridad SHA-256 en comprobantes."
      }
    }
    $WorkReceiptsArchive = $ReceiptsArchive
    if ($ReceiptsArchive.EndsWith(".enc")) {
      if (-not $env:BACKUP_ENCRYPTION_KEY) {
        throw "Define BACKUP_ENCRYPTION_KEY para descifrar comprobantes."
      }
      $DecryptedRec = Join-Path $TempDir "decrypted-receipts.zip"
      node $CryptoScript decrypt $ReceiptsArchive $DecryptedRec
      if ($LASTEXITCODE -ne 0) {
        throw "Falló el descifrado/autenticación AES-256-GCM de comprobantes."
      }
      $WorkReceiptsArchive = $DecryptedRec
    }
    $DestReceipts = if ($ReceiptsRestoreDir) { $ReceiptsRestoreDir } else { Join-Path $TempDir "receipts_verify" }
    New-Item -ItemType Directory -Force -Path $DestReceipts | Out-Null
    Expand-Archive -Path $WorkReceiptsArchive -DestinationPath $DestReceipts -Force
    $RestoredCount = (Get-ChildItem -Path $DestReceipts -File).Count
    Write-Output "[RESTORE] Comprobantes restaurados y verificados: $RestoredCount archivo(s) en $DestReceipts"
  }

  Write-Output "[RESTORE] Restauración completada exitosamente en '$TargetDatabase'."
} finally {
  if (Test-Path $TempDir) {
    Remove-Item -Path $TempDir -Recurse -Force
  }
}

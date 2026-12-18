param(
  [string]$ContainerName = "nurys_salon_mysql",
  [string]$Database = "nurys_salon",
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"

# Cargar variables de .env en la raíz del proyecto
$ProjectRoot = Split-Path $PSScriptRoot -Parent
$EnvPath = Join-Path $ProjectRoot ".env"
if (Test-Path $EnvPath) {
  Get-Content $EnvPath | ForEach-Object {
    if ($_ -match "^\s*([^#][^=]+)=(.*)$") {
      [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), "Process")
    }
  }
}

$RootPassword = $env:MYSQL_ROOT_PASSWORD
if (-not $RootPassword) {
  throw "Define MYSQL_ROOT_PASSWORD en .env antes de ejecutar el respaldo."
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$SqlFile = Join-Path $BackupDir "${Database}-${Timestamp}.sql"
$ZipFile = Join-Path $BackupDir "${Database}-${Timestamp}.zip"
$HashFile = "${ZipFile}.sha256"
$LogFile = Join-Path $BackupDir "backup-history.log"
$UploadsSource = Join-Path $ProjectRoot "backend\uploads\receipts"
$UploadsArchive = Join-Path $BackupDir "receipts-${Timestamp}.zip"
$UploadsHashFile = "${UploadsArchive}.sha256"

function Write-Sha256File([string]$TargetPath, [string]$OutHashPath) {
  $hash = (Get-FileHash -Path $TargetPath -Algorithm SHA256).Hash.ToLowerInvariant()
  $name = Split-Path $TargetPath -Leaf
  "$hash  $name" | Out-File -FilePath $OutHashPath -Encoding ascii
  return $hash
}

try {
  Write-Output "[BACKUP] Generando respaldo lógico de '$Database' desde '$ContainerName'..."
  docker exec -e "MYSQL_PWD=$RootPassword" $ContainerName `
    mysqldump -u root --single-transaction --routines --triggers --databases $Database `
    | Out-File -FilePath $SqlFile -Encoding utf8

  if ($LASTEXITCODE -ne 0 -or (Get-Item $SqlFile).Length -lt 100) {
    throw "El respaldo SQL falló o está vacío."
  }

  Compress-Archive -Path $SqlFile -DestinationPath $ZipFile -Force
  Remove-Item $SqlFile -Force

  $CryptoScript = Join-Path $PSScriptRoot "backup-crypto.js"
  $EncryptionMode = "sin_cifrado"
  $FinalDbFile = $ZipFile

  if ($env:BACKUP_ENCRYPTION_KEY) {
    $EncZipFile = "${ZipFile}.enc"
    node $CryptoScript encrypt $ZipFile $EncZipFile
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $EncZipFile)) {
      throw "Falló el cifrado autenticado AES-256-GCM del respaldo SQL."
    }
    Remove-Item $ZipFile -Force
    $FinalDbFile = $EncZipFile
    $EncryptionMode = "AES-256-GCM"
  }

  # SHA-256 verifica integridad de almacenamiento/transporte (no sustituye la autenticación AES-256-GCM)
  $FinalHashFile = "${FinalDbFile}.sha256"
  $DbHash = Write-Sha256File -TargetPath $FinalDbFile -OutHashPath $FinalHashFile
  $DbSizeKb = [Math]::Round((Get-Item $FinalDbFile).Length / 1KB, 2)

  $ReceiptsStatus = "sin_comprobantes"
  if (Test-Path $UploadsSource) {
    $Files = Get-ChildItem -Path $UploadsSource -File | Where-Object { $_.Name -ne ".gitkeep" }
    if ($Files.Count -gt 0) {
      Compress-Archive -Path $Files.FullName -DestinationPath $UploadsArchive -Force
      $FinalUploadsArchive = $UploadsArchive
      if ($env:BACKUP_ENCRYPTION_KEY) {
        $EncUploads = "${UploadsArchive}.enc"
        node $CryptoScript encrypt $UploadsArchive $EncUploads
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $EncUploads)) {
          throw "Falló el cifrado autenticado AES-256-GCM de comprobantes."
        }
        Remove-Item $UploadsArchive -Force
        $FinalUploadsArchive = $EncUploads
      }
      $RecHash = Write-Sha256File -TargetPath $FinalUploadsArchive -OutHashPath "${FinalUploadsArchive}.sha256"
      $ReceiptsStatus = "ok($($Files.Count) archivos, enc=$EncryptionMode, sha256=$($RecHash.Substring(0,12)))"
      Write-Output "[BACKUP] Comprobantes respaldados en $FinalUploadsArchive (SHA-256: $RecHash)"
    }
  }

  # Retención real de N días (14 días por defecto)
  $Cutoff = (Get-Date).AddDays(-$RetentionDays)
  Get-ChildItem -Path $BackupDir | Where-Object {
    ($_.Name -like "*.zip" -or $_.Name -like "*.enc" -or $_.Name -like "*.sha256") -and $_.LastWriteTime -lt $Cutoff
  } | Remove-Item -Force

  $LogLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') | DB=$Database | STATUS=OK | CRYPTO=$EncryptionMode | FILE=$(Split-Path $FinalDbFile -Leaf) | SIZE_KB=$DbSizeKb | SHA256=$DbHash | RECEIPTS=$ReceiptsStatus"
  Add-Content -Path $LogFile -Value $LogLine -Encoding UTF8

  Write-Output "[BACKUP] Respaldo completado ($EncryptionMode): $FinalDbFile (SHA-256: $DbHash)"
} catch {
  $ErrLine = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') | DB=$Database | STATUS=FAILED | ERROR=$($_.Exception.Message)"
  Add-Content -Path $LogFile -Value $ErrLine -Encoding UTF8
  throw
}

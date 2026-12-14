$ErrorActionPreference = 'Stop'

Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))

Write-Host '== Lint ==' -ForegroundColor Cyan
npm.cmd run lint

Write-Host '== Unit / component tests ==' -ForegroundColor Cyan
npm.cmd test

Write-Host '== Build ==' -ForegroundColor Cyan
npm.cmd run build

Write-Host '== Firestore rules and emulator sync ==' -ForegroundColor Cyan
npm.cmd run test:rules

Write-Host '== E2E ==' -ForegroundColor Cyan
npm.cmd run test:e2e

Write-Host 'All Runnn checks passed.' -ForegroundColor Green

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$rootDir = $PSScriptRoot
if (-not $rootDir) {
    $rootDir = Get-Location
}

$backendDir = Join-Path $rootDir "backend"
$frontendDir = Join-Path $rootDir "frontend"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "    منصة التسويق الذكي (AI Marketing Platform)            " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

function Test-Backend {
    try {
        $res = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/meta/health" -UseBasicParsing -TimeoutSec 1 -ErrorAction SilentlyContinue
        return ($res.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Test-Frontend {
    try {
        $res = Invoke-WebRequest -Uri "http://127.0.0.1:3000" -UseBasicParsing -TimeoutSec 1 -ErrorAction SilentlyContinue
        return ($res.StatusCode -ge 200 -and $res.StatusCode -lt 400)
    } catch {
        return $false
    }
}

if (Test-Backend) {
    Write-Host "[✓] خادم الباك إند (FastAPI) يعمل بالفعل على المنفذ 8000." -ForegroundColor Green
    $backendStarted = $true
} else {
    Write-Host "[1/2] جاري تشغيل خادم الباك إند (FastAPI) في نافذة منفصلة..." -ForegroundColor Yellow
    $backendCmd = "title Backend - FastAPI (Port 8000) & cd /d `"$backendDir`" & python -m uvicorn app.main:app --reload --port 8000"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/k `"$backendCmd`"" -WindowStyle Normal
    $backendStarted = $false
}

if (Test-Frontend) {
    Write-Host "[✓] خادم الفرونت إند (Next.js) يعمل بالفعل على المنفذ 3000." -ForegroundColor Green
    $frontendStarted = $true
} else {
    Write-Host "[2/2] جاري تشغيل خادم الفرونت إند (Next.js) في نافذة منفصلة..." -ForegroundColor Yellow
    $frontendCmd = "title Frontend - Next.js (Port 3000) & cd /d `"$frontendDir`" & npm.cmd run dev"
    Start-Process -FilePath "cmd.exe" -ArgumentList "/k `"$frontendCmd`"" -WindowStyle Normal
    $frontendStarted = $false
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " جاري التحقق من جاهزية السيرفرات والتأكد من استجابتها..." -ForegroundColor White
Write-Host " لن يتم فتح المتصفح حتى يصبح كل شيء جاهزاً بنسبة 100%!" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$backendReady = Test-Backend
$frontendReady = Test-Frontend
$maxWaitSeconds = 90
$elapsed = 0

while (-not ($backendReady -and $frontendReady)) {
    Start-Sleep -Seconds 2
    $elapsed += 2

    if (-not $backendReady) {
        if (Test-Backend) {
            $backendReady = $true
            Write-Host " [✓] تم الاتصال بالباك إند بنجاح (Port 8000)" -ForegroundColor Green
        }
    }

    if (-not $frontendReady) {
        if (Test-Frontend) {
            $frontendReady = $true
            Write-Host " [✓] تم الاتصال بالفرونت إند بنجاح (Port 3000)" -ForegroundColor Green
        }
    }

    if (-not ($backendReady -and $frontendReady)) {
        Write-Host " ... في انتظار اكتمال تشغيل الخدمات ($elapsed ثانية) " -ForegroundColor DarkGray
    }

    if ($elapsed -ge $maxWaitSeconds) {
        Write-Host ""
        Write-Host "[!] تنبيه: استغرق التشغيل وقتاً أطول من المتوقع ($maxWaitSeconds ثانية)." -ForegroundColor Red
        Write-Host "يرجى مراجعة نافذة الباك إند أو نافذة الفرونت إند لمعرفة أي رسائل خطأ." -ForegroundColor Yellow
        break
    }
}

if ($backendReady -and $frontendReady) {
    Write-Host ""
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "  ✨ ممتاز! جميع الخدمات تعمل الآن بكفاءة وبدون أي مشاكل! " -ForegroundColor Green
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host " - واجهة تسجيل الدخول والتسجيل: http://localhost:3000/login" -ForegroundColor Cyan
    Write-Host " - لوحة التحكم:                 http://localhost:3000/dashboard" -ForegroundColor Cyan
    Write-Host " - وثائق الـ API:               http://localhost:8000/docs" -ForegroundColor Cyan
    Write-Host " - الحساب التجريبي الاختياري:   demo@demo.local / demo12345" -ForegroundColor DarkGray
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host " جاري فتح صفحة تسجيل الدخول / إنشاء الحساب الآن..." -ForegroundColor Yellow
    Write-Host ""
    Start-Sleep -Seconds 1
    Start-Process "http://localhost:3000/login"
    
    Write-Host ""
    Write-Host "اضغط Enter في أي وقت لإغلاق هذه النافذة (ستستمر الخوادم بالعمل)..." -ForegroundColor DarkGray
    Read-Host | Out-Null
}

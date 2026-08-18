@echo off
REM xhs-workbench 原生开发环境变量（JDK 17 + Android SDK）
REM 用法：在本项目目录打开 Git Bash / CMD，执行：  source android_env.bat   （CMD 直接 android_env.bat）
REM 或在 PowerShell：  .\android_env.bat

set "JAVA_HOME=C:/Users/86175/jdk17/jdk-17.0.20+8"
set "ANDROID_HOME=C:/Users/86175/AppData/Local/Android/Sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"

REM 追加到 PATH（避免重复追加）
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\emulator;%ANDROID_HOME%\cmdline-tools\latest\bin;%PATH%"

echo [OK] 已设置 Android 原生开发环境变量：
echo   JAVA_HOME      = %JAVA_HOME%
echo   ANDROID_HOME   = %ANDROID_HOME%
echo   验证 java:
java -version
echo   验证 adb:
adb version | head -1

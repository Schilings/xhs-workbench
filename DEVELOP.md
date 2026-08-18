# xhs-workbench 开发与部署文档（含迁移指南）

小红书博主工作台（Expo SDK 57 + React Native）。本文档覆盖：本地环境搭建、依赖镜像、日常开发（模拟器 / 真机热重载）、打包发布、以及**换电脑迁移**的完整步骤。

> 适用日期：2026-08-18。Expo SDK 57 / React Native 0.86 / Node 22。

---

## 0. 一句话架构

- 纯前端 App，**没有后端**：JS 直接调用 OpenAI 兼容的 AI 接口（`src/utils/ai.js`）。
- 三端共用一套 JS：Android（原生）、iOS（原生，本次未打包）、Web（浏览器）。
- 文件解析（BF 简报上传）在 `src/utils/fileParser.js`，已统一 Web / 原生解析路径。

---

## 1. 换电脑 / 全新环境：从零搭建

### 1.1 必须安装的软件

| 工具 | 版本 | 说明 |
|---|---|---|
| Node.js | 20+（建议 22） | 不要用系统自带旧版；可用 nvm 管理 |
| Git | 任意新版 | 代码版本管理 |
| Java JDK | 17（Android 构建必须） | 装完设 `JAVA_HOME` |
| Android Studio | 最新 | 仅当需要**本地打 APK / 跑模拟器**时安装 |
| Python | 3.10+（可选） | 仅文档/脚本辅助，应用本身不需要 |

### 1.2 网络镜像（重要，在中国大陆必配）

GFW 会挡 npm 官方源、Expo CDN、Google Maven。请提前配置：

```bash
# npm / yarn 国内镜像
npm config set registry https://registry.npmmirror.com
# 若用 yarn
yarn config set registry https://registry.npmmirror.com

# Gradle 阿里云镜像（本地打 APK 时需要，见第 4 节）
# 在 ~/.gradle/init.gradle 写入（见 4.2）
```

### 1.3 拉代码（两种来源）

**方式 A：git bundle 离线包（当前推荐，无需 GitHub / 网络 / 鉴权）**
本项目目前没有配置 GitHub 远程。已生成离线克隆包 **`xhs-workbench-migration.bundle`**（位于项目目录上一级，含完整提交历史），把它拷到新机器任意目录后：

```bash
git clone xhs-workbench-migration.bundle xhs-workbench
cd xhs-workbench
npm install          # 或 yarn
```

**方式 B：GitHub 远程（若要协作 / 云端备份）**
在你的新机器连上 GitHub 后，我可以把仓库推到 `Schilings/xhs-workbench`（私有），之后：

```bash
git clone https://github.com/Schilings/xhs-workbench.git
cd xhs-workbench
npm install
```

> 本项目**没有后端、没有密钥文件**，`node_modules/` 和 `/android/` 构建产物都被 `.gitignore` 忽略，**可直接 git 克隆迁移**。唯一的"环境"是上面那些全局工具 + 镜像配置，照 1.1 / 1.2 重装即可。`/android/` 不在仓库里，新机器上跑 `npx expo run:android` 会自动 `prebuild` 重新生成。

### 1.4 还原原生（Android）工程

```bash
npx expo prebuild --platform android   # 生成 android/ 原生目录
```
（首次需要，之后 `node_modules` 和 `android/` 都在本地；`android/` 已被 gitignore，换机需重新 `prebuild` 或纳入版本管理——见第 5 节坑位。）

### 1.5 本机已预装的工具链（换机可跳过，直接复用）

当前**开发机器（86175）**已装好下列组件，若后续仍在本机开发，无需重复安装；换机则按 1.1 / 2.1 重装：

| 组件 | 路径 | 说明 |
|---|---|---|
| JDK 17 (Temurin) | `C:/Users/86175/jdk17/jdk-17.0.20+8` | 已设 `JAVA_HOME` 指向此 |
| Android SDK | `C:/Users/86175/AppData/Local/Android/Sdk` | 含 platform-tools / emulator / platforms;android-34 / build-tools;34.0.0 / system-images;android-34;google_apis;x86_64 |
| 一键环境脚本 | `android_env.bat`（项目根） | 双击/执行即设好 `JAVA_HOME` / `ANDROID_HOME` / PATH |

**用法**：在本项目目录打开 Git Bash，执行 `. android_env.bat`（CMD 直接 `android_env.bat`），即加载全部原生开发环境变量，随后可直接 `npx expo run:android`。

> 注意：模拟器 **GUI 需要显示器**。这里说的"无显示器"是**本 Agent 的执行环境（云端沙箱）的限制**，不是你这台开发机。你本机是正常 Windows，有显卡 / 虚拟化支持，**模拟器能直接跑 GUI 窗口**。下面的命令请在你**自己的终端**（不是 Agent 执行壳）里执行。若想在本 Agent 里验证"原生构建能否跑通"，可改用 §4 的 `assembleDebug` 产出 debug APK 兜底。

---

## 2. 日常开发：怎么"热部署"测功能

**核心概念**：`npx expo start` 只是启动 **Metro 打包服务器**，它向你设备/模拟器**流式推送 JS**。
- 要测**原生 App**（Android/iOS）：设备上必须跑着一个**原生运行时**（模拟器，或装了 dev-build 的真机），JS 才会进原生运行时。
- 如果把 `http://<局域网IP>:8081` 在**手机浏览器**里打开 → 那是**网页版**，不是原生 App。这正是"为什么我测出来是网页版"的原因。

### 2.1 推荐：Android 模拟器（最像正常开发，无需手机）

> ⚠️ 模拟器必须运行在**带显示器 + 已装 Android SDK** 的开发机上。你这台机器完全满足（JDK17 / SDK / `xhsPixel7` AVD 都已装好），下面的命令在你**自己的终端**里跑即可，**不用手动装 APK**。

### 2.0 前置必做：硬件加速驱动（仅首次，否则模拟器一启动就退）

x86_64 模拟器**必须**有硬件加速，否则报 `x86_64 emulation currently requires hardware acceleration! / Android Emulator hypervisor driver is not installed`。两台驱动二选一（互斥）：

**方案 A（推荐，无需重启）：装 Google AEHD 驱动**
```cmd
:: ① 以管理员身份打开 CMD（开始搜 cmd → 右键“以管理员身份运行”）
:: ② 下载驱动包（需联网走 Google；本机 SDK 已含 sdkmanager）
sdkmanager "extras;google;Android_Emulator_Hypervisor_Driver"
:: ③ 安装内核驱动（必须管理员；要求 Hyper-V 处于关闭状态，本机已确认关闭）
"%ANDROID_HOME%\extras\google\Android_Emulator_Hypervisor_Driver\silent_install.bat"
:: 看到 “State: installed” 即成功，无需重启。
```

**方案 B（不用下载，但需重启）：启用 Windows 自带的 WHPX**
- 控制面板 → 程序 → 启用或关闭 Windows 功能 → 勾选 **“Windows 虚拟机监控程序平台”(Windows Hypervisor Platform)** → 确定并重启。
- 重启后模拟器自动改用 WHPX，无需装 AEHD。
- 适用：本机已开 Hyper-V / 用 WSL2 / Docker（此时 AEHD 装不上，必须用 WHPX）。

> 检查本机是否开了 Hyper-V：`PowerShell (Get-CimInstance Win32_ComputerSystem).HypervisorPresent` 返回 `True` 即已开。本机当前为 `False`（关），故方案 A 可直接用。

### 2.1.0 本机已就绪：直接开干（最快，无需每次打包 APK）

你本机已经具备全部原生工具链（JDK17、Android SDK、`xhsPixel7` AVD）。日常开发**根本不用打 APK**——模拟器起来后，JS 改动靠 Metro 热重载秒级生效。

**路线 A（推荐，一条命令全包）：** 在当前已配好环境变量的终端（先 `. android_env.bat` 或直接用装好变量的 CMD）里：
```bash
cd xhs-workbench
npx expo run:android      # 首次：自动 prebuild + 编译原生工程（几分钟）并装进模拟器、拉起 Metro
                         # 之后改 JS 保存即热重载，不再重编原生
```
> `npx expo run:android` 内部会自动：①启动/连接模拟器 ②编译并安装调试版 ③拉起 Metro。你只管改代码、保存，模拟器里秒级刷新。

**路线 B（自己掌控模拟器窗口，两步）：** 想单独看模拟器 GUI、或 A 路线没自动起模拟器时：
```bash
# 终端 1：先起模拟器（已建好的 AVD 叫 xhsPixel7）
emulator -avd xhsPixel7
#   首次会解压系统镜像稍慢，进桌面即可。之后常驻，不用每次关。

# 终端 2：另开一个，启动 Metro 并装 dev 版
cd xhs-workbench
npx expo start
#   终端里按 a → 自动构建并安装调试版到模拟器；之后在 Metro 交互里按 r 热重载，
#   或直接在模拟器开发菜单（Ctrl+M）里 Reload。
```
> 关键区别：手机**浏览器**打开局域网 URL = 网页版；要原生体验必须用模拟器（或 dev-build 真机）连 Metro。**不要**在手机浏览器里开那个 URL。

**日常循环一句话**：模拟器常驻 → `npx expo start` → 改代码保存 → 模拟器秒级热重载。只有加了原生模块 / 改了 gradle / SDK 才需重新 `npx expo run:android`。

> ⚠️ **老显卡 / 弱 GPU 必看（本机已处理）**：若模拟器窗口一闪就退、报 `quit before it finished opening`，几乎都是窗口模式的 GPU 渲染崩溃。本机是 **NVIDIA GT 710 亮机卡**，已把 AVD 配置里的 `hw.gpu.mode` 从 `auto` 改成 `swiftshader`（强制软件渲染）解决。**换机后重装 AVD 若再遇到**：编辑 `~/.android/avd/<你的AVD>.avd/config.ini`，把 `hw.gpu.mode=auto` 改为 `hw.gpu.mode=swiftshader` 即可。软件渲染略慢但稳定；想要流畅可改用真机 USB 调试（见 §2.2），完全不吃显卡。
>
> 另外：模拟器**首次冷启动很慢**（要建 10GB 数据分区 + 初始化），`npx expo run:android` 自动拉起时可能等不及而超时。稳妥做法：**先手动 `emulator -avd xhsPixel7` 让它彻底进桌面**，再在另一终端跑 `npx expo run:android`（它会连上已运行的模拟器，不再重复拉起）。

**一次性准备（仅首次 / 换机时）：**
1. 装 **Android Studio**（最新版，自带 JDK 17 + SDK Manager + Emulator 安装器）。
2. 打开 Android Studio → **Settings / SDK Manager**：
   - **SDK Platforms**：勾选 **Android 14 (API 34)**（或 35）→ Apply 安装。
   - **SDK Tools**：勾选 **Android SDK Platform-Tools**、**Android SDK Build-Tools**、**Android Emulator** → Apply 安装。
   - （GFW 若挡 Google 下载：SDK Manager 里把下载站点切到国内镜像，或用腾讯云 / 阿里云 Android 镜像源。）
3. **AVD Manager** → Create Virtual Device → 选一款 Phone（如 Pixel 7）→ 选刚装的 **API 34 系统镜像（x86_64）** → Finish；然后点 ▶ 启动模拟器，确认能进桌面。
4. 设环境变量（系统变量）：
   ```
   ANDROID_HOME = C:\Users\<你的用户名>\AppData\Local\Android\Sdk
   PATH 追加    = %ANDROID_HOME%\platform-tools
   ```
   （设完重开终端，`adb devices` 能看到模拟器即成功。）
   - **本机已预装**：直接执行项目根目录的 `android_env.bat`（`. android_env.bat`）即可一次性设好全部变量，无需手动配（见 1.5）。

**日常开发循环：**
```bash
cd xhs-workbench
npx expo run:android      # 首次编译原生工程（几分钟），自动装到模拟器并启动，同时拉起 Metro
```
- 之后**改 JS 保存即热重载**进模拟器，秒级生效，不再重编原生。
- 若 Metro 没在跑，单独 `npx expo start` 即可；模拟器里的 App 会自动重连 Metro（开发菜单里也可手动 Reload）。
- 原生开发菜单：模拟器里按 `Ctrl+M`（Mac 上 `Cmd+M`）。
- 注意：`npx expo run:android` 不需要 `expo-dev-client`——它打的就是带开发菜单的调试版，自动连 Metro。

### 2.2 备选：真机 + 原生 dev build（需同一网络或隧道）

```bash
# 一次性打一个调试包（含 expo-dev-client），装到手机：
eas build --profile development --platform android
# 手机装上后，电脑跑：
npx expo start
# 用手机上那个 dev-build App 自带的扫码器扫终端里的 exp:// 二维码
```
> 注意：dev-build / 模拟器**必须和 Metro 服务器网络可达**。若开发机在云/远程环境（如本机在云端沙箱），手机连不上 → 这种情况优先用 2.1 模拟器，或改用网页版测 UI。

### 2.3 网页版（最快，但只能验证 Web 端行为）

```bash
npx expo start --web
# 浏览器打开 http://localhost:8081
```
注意：**部分原生专属能力在 Web 上表现不同**（见第 5 节"Web/原生分叉点"）。

---

## 3. 功能与已知限制（Web / 原生差异）

| 功能 | Web | Android 原生 | 说明 |
|---|---|---|---|
| 上传 BF：PDF | ✅ 文字+页面图 | ✅ 文字（已支持） | 原生端无 canvas，**暂不抽取 PDF 内嵌图片**，文字已送 AI |
| 上传 BF：Word / PPT | ✅ | ✅ | 走 jszip，两端一致 |
| 上传 BF：图片 / txt | ✅ | ✅ | 两端一致 |
| 档期闹钟 / 通知 | ❌ | ✅ | `expo-notifications` 仅原生生效 |
| 设置里导出/导入备份 | ✅ | ⚠️ 静默跳过 | 原生端用 `document`/`FileReader`，被跳过（功能待补） |
| 案例库添加截图 | ✅ 带压缩 | ✅ 不压缩 | 原生端 `shrinkDataUrl` 无 canvas 直接原样存 |

**PDF 在原生端现已支持文字抽取**（之前误判为"设计不支持"，实为未接解析库）。图片型扫描 PDF 在原生端仍需走网页版。

---

## 4. 打包发布 APK（本地，因 EAS 云构建被墙）

EAS 云端构建连不上，必须**本地构建**。要点（已验证可行）：

### 4.1 前置
- 已装 JDK 17 + Android SDK + 环境变量 `JAVA_HOME` / `ANDROID_HOME` / `ANDROID_SDK_ROOT`。
- 已 `npx expo prebuild --platform android`（生成 `android/`）。

### 4.2 Gradle 镜像（写在 `~/.gradle/init.gradle`）

```groovy
allprojects {
  repositories {
    def mirrors = ['https://maven.aliyun.com/repository/google',
                   'https://maven.aliyun.com/repository/public',
                   'https://maven.aliyun.com/repository/gradle-plugin']
    repositories { mirrors.each { maven { url it } } }
  }
}
```

### 4.3 构建（路径必须短！Windows 长路径会失败）

```bash
# 把项目放到短路径，例如 C:\xhsbuild\ 下（避免 node_modules 嵌套触发 MAX_PATH）
cd android
./gradlew assembleRelease        # 产出 app-release-unsigned.apk
```

### 4.4 签名 + 安装

```bash
# 用 debug keystore 签名（演示用）：
keytool -genkey -v -keystore debug.keystore -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 10000
# 用 apksigner（Android SDK build-tools）对齐+签名：
zipalign -p 4 app-release-unsigned.apk app-release-aligned.apk
apksigner sign --ks debug.keystore --ks-key-alias androiddebugkey app-release-aligned.apk
apksigner verify app-release-aligned.apk
```

> 实测：首次构建约 27 分钟；同一台机器二次构建因 gradle 缓存会快很多。
> 构建缓存与 `android/` 目录**不进 git**，换机需重新 `prebuild` + 重新配置 4.2。

---

## 5. 踩坑记录（换机/排错必看）

1. **`expo-file-system@57` 的 `File` 类只有 `arrayBuffer()`**，没有 `base64()` / `text()`。原生端文件解析一律改用 `file.arrayBuffer()`（见 `fileParser.js` 的 `arrayBufferToBase64` / `arrayBufferToUtf8`，已自带不依赖 `btoa` 的转码以兼容 Hermes）。
2. **PDF 解析用 `pdfjs-dist@4.7.76` 的 `legacy/build/pdf.mjs`**，已装进 `node_modules` 并登记 `package.json` 依赖；动态 `import()` 加载，原生端无 Worker 自动回退主线程 fake worker。若某天 `npm install` 因网络/缓存失败，**手动补装**：从 `https://registry.npmmirror.com/pdfjs-dist/-/pdfjs-dist-4.7.76.tgz`（或 cdn.npmmirror.com 对应路径）下载离线安装。
3. **`Promise.withResolvers`**：`fileParser.js` 顶部已加 Hermes 兼容 polyfill。
4. **npm 缓存 `EPERM`**：本机 npm 缓存目录偶发权限/杀软锁。可 `npm install --cache <可写路径>` 或清理 `%LocalAppData%\npm-cache`。
5. **Windows 长路径**：构建必须短路径（见 4.3）。
6. **测试时"变成网页版"**：见第 2 节——手机浏览器打开局域网 URL = 网页版；要原生体验必须用模拟器或 dev-build 真机。

---

## 6. 目录速览

```
src/
  screens/       各页面（MoreScreen / WritingScreen / CasesScreen / SettingsScreen ...）
  utils/
    fileParser.js  文件解析（PDF/Word/PPT/txt/图片 → {text, images}）
    ai.js          AI 调用 + 违禁词检查
    aiModel.js     多模态（文字+图片）解析 BF
    image.js       案例截图处理
  data/
    builtinBannedWords.js  内置高危违禁词库（~400 词，默认常在，与用户可编辑词库分离合并）
app.json / package.json / eas.json   工程配置
```

---

## 7. 迁移 Checklist（换新电脑照做）

- [ ] 装 Node 22 + Git（全局）
- [ ] 装 **Android Studio**（自带 JDK 17 + SDK Manager + Emulator）：按需勾装 API 34 Platform / Platform-Tools / Build-Tools / Emulator，建一个 AVD 并启动（见 2.1）
- [ ] 配 npm 镜像（1.2）
- [ ] 拉代码：用 **git bundle**（`git clone xhs-workbench-migration.bundle xhs-workbench`，方式 A）或 GitHub 远程（方式 B，见 1.3）
- [ ] `npm install`
- [ ] 设 `ANDROID_HOME` 并把 `platform-tools` 加进 PATH（2.1 第 4 步）
- [ ] 日常开发：`npx expo run:android`（模拟器，自动 prebuild + 热重载）——**无需先手动 prebuild**
- [ ] 若要本地打发布包：配 `~/.gradle/init.gradle` 阿里云镜像（4.2），再 `gradlew assembleRelease` + 签名（4.3–4.4）
- [ ] 发布 APK：`gradlew assembleRelease` + 签名（第 4 节）

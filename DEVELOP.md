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

### 1.3 拉代码

```bash
git clone <你的远程仓库地址> xhs-workbench
cd xhs-workbench
npm install          # 或 yarn
```

> 本项目**没有后端、没有密钥文件**，`node_modules/` 和构建产物都被 `.gitignore` 忽略，**可直接 git 克隆迁移**。唯一的"环境"是上面那些全局工具 + 镜像配置，照 1.1 / 1.2 重装即可。

### 1.4 还原原生（Android）工程

```bash
npx expo prebuild --platform android   # 生成 android/ 原生目录
```
（首次需要，之后 `node_modules` 和 `android/` 都在本地；`android/` 已被 gitignore，换机需重新 `prebuild` 或纳入版本管理——见第 5 节坑位。）

---

## 2. 日常开发：怎么"热部署"测功能

**核心概念**：`npx expo start` 只是启动 **Metro 打包服务器**，它向你设备/模拟器**流式推送 JS**。
- 要测**原生 App**（Android/iOS）：设备上必须跑着一个**原生运行时**（模拟器，或装了 dev-build 的真机），JS 才会进原生运行时。
- 如果把 `http://<局域网IP>:8081` 在**手机浏览器**里打开 → 那是**网页版**，不是原生 App。这正是"为什么我测出来是网页版"的原因。

### 2.1 推荐：Android 模拟器（最像正常开发，无需手机）

```bash
# 1) 用 Android Studio 装好：一个 SDK Platform（API 34 左右）+ 一个系统镜像 + Android Emulator
# 2) 创建一个 AVD（虚拟设备），启动它
# 3) 在本项目目录运行：
npx expo run:android
```
首次会编译原生工程（几分钟），之后 Metro 启动，改 JS 保存即**热重载**进模拟器，秒级生效，不再重新编译原生。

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

- [ ] 装 Node 22 + Git + JDK 17 + Android Studio（按需）
- [ ] 配 npm 镜像（1.2）
- [ ] `git clone` 本项目
- [ ] `npm install`
- [ ] `npx expo prebuild --platform android`（要打 APK / 跑模拟器时）
- [ ] 配 `~/.gradle/init.gradle` 阿里云镜像（要本地构建时）
- [ ] 日常开发：`npx expo run:android`（模拟器）或 `eas build --profile development`（真机）
- [ ] 发布：`gradlew assembleRelease` + 签名（第 4 节）

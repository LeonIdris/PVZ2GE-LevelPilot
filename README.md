# PVZ2GE LevelPilot

适用于 Plants vs. Zombies 2 Gardendless 的七个独立关卡自动操作 Mod。每个包只在对应关卡接管，可按需安装。

| 关卡与源码 | 版本 | 打法 | 下载 |
| --- | --- | --- | --- |
| [幽灵辣椒任务 2](mods/GhostPilot) | 1.2.9 | 自动选择传送带卡片、种植并调度矿车。 | [GhostPilot-1.2.9.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/GhostPilot-1.2.9.zip) |
| [巨浪沙滩 36](mods/Beach36) | 1.0.1 | 自动瞄准香蕉、鳄梨截击，危急时使用叶绿素。打法参考 TS_Inoob。 | [Beach36-1.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Beach36-1.0.1.zip) |
| [巨浪沙滩 41](mods/Beach41) | 1.3.1 | 棱镜草普通攻击，控制波长，自动收集但不使用叶绿素。 | [Beach41-1.3.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Beach41-1.3.1.zip) |
| [云端堡垒 32](mods/Sky32) | 1.1.0 | 优先处理甲板威胁，僵王可被命中时使用飞天射手大招。 | [Sky32-1.1.0.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Sky32-1.1.0.zip) |
| [古埃及 34](mods/Egypt34) | 2.0.1 | 前两波合炸，规划樱桃炸弹的使用时机，末波搜索落点。 | [Egypt34-2.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Egypt34-2.0.1.zip) |
| [古埃及 35](mods/Egypt35) | 2.0.0 | 传送带布阵、重建防线、拦截冲锋，按各路压力选择大招。 | [Egypt35-2.0.0.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Egypt35-2.0.0.zip) |
| [冰河世界 39](mods/Ice39) | 2.0.1 | 锁 A 难度，解冻樱桃，钢地刺配合眩晕洋葱，不使用叶绿素。 | [Ice39-2.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.1.0/Ice39-2.0.1.zip) |

幽灵辣椒任务 2 收录自 [GhostPilot 1.2.9](https://github.com/LeonIdris/PVZ2GE-GhostPilot/releases/tag/v1.2.9)，原仓库保留独立发布记录。

## 安装与使用

1. 从 [Releases](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases) 下载所需关卡的 ZIP，保留压缩包原样。GitHub 自动生成的 Source code 压缩包包含整个项目，不能直接导入。
2. 在游戏的 GP-Next 模组管理器中导入对应 ZIP 并启用。若已有旧版，请替换旧版，按游戏提示重启。
3. 手动进入对应关卡。停用时在模组管理器中关闭对应包。

## 兼容性与注意事项

- 使用 GP-Next API 2，含需要信任执行的 JavaScript。可先查看每个目录下的 `pack.json` 和 `scripts/main.js`，并用发布页的 `SHA256SUMS.txt` 核对下载文件。
- 冰河 39 会自动铲除部分向日葵，并在本地记录对局。2.0.1 修复重甲识别，已做离线模拟和局部日志回放，尚未确认实机通关。
- 埃及两关会在游戏本地存储记录对局。源码保留限时实测入口和失败重试逻辑，日常使用请手动进关。
- 游戏更新、难度和随机出怪都会影响表现。避免同时启用接管同一关卡的其他自动操作模组。
- 这是玩家制作的非官方项目，不包含游戏本体、存档或关卡资源。


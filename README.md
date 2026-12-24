# LevelPilot

《植物大战僵尸 2：Gardendless》关卡自动操作模组合集。每个关卡都是独立模组，按需下载安装即可。

## 支持关卡

| 关卡与源码 | 版本 | 打法 | 下载 |
| --- | --- | --- | --- |
| [幽灵辣椒任务 2](mods/GhostPilot) | 1.2.9 | 自动选择传送带卡片、种植并调度矿车。 | [GhostPilot-1.2.9.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/GhostPilot-1.2.9.zip) |
| [巨浪沙滩 36](mods/Beach36) | 1.0.1 | 自动瞄准香蕉、鳄梨截击，危急时使用叶绿素。 | [Beach36-1.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Beach36-1.0.1.zip) |
| [巨浪沙滩 41](mods/Beach41) | 1.3.1 | 棱镜草普通攻击，控制波长，自动收集但不使用叶绿素。 | [Beach41-1.3.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Beach41-1.3.1.zip) |
| [云端堡垒 32](mods/Sky32) | 1.1.0 | 优先处理甲板威胁，僵王可被命中时使用飞天射手大招。 | [Sky32-1.1.0.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Sky32-1.1.0.zip) |
| [古埃及 34](mods/Egypt34) | 2.0.1 | 前两波合炸，规划樱桃炸弹的使用时机，末波搜索落点。 | [Egypt34-2.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Egypt34-2.0.1.zip) |
| [古埃及 35](mods/Egypt35) | 2.0.0 | 传送带布阵、重建防线、拦截冲锋，按各路压力选择大招。 | [Egypt35-2.0.0.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Egypt35-2.0.0.zip) |
| [冰河世界 39](mods/Ice39) | 2.0.1 | 锁 A 难度，解冻樱桃，钢地刺配合眩晕洋葱，不使用叶绿素。 | [Ice39-2.0.1.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Ice39-2.0.1.zip) |
| [黑暗时代 29](mods/Dark29) | 1.0.0 | 自动识别出怪墓碑，使用传送带上的噬碑藤。 | [Dark29-1.0.0.zip](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/Dark29-1.0.0.zip) |

## 安装与使用

1. 下载对应关卡的 ZIP 文件，无需解压。
2. 按 F9 打开 GP-Next，开启 JS Modding。
3. 在模组管理中导入并启用对应的 ZIP，按提示重启游戏。
4. 手动进入对应关卡，模组会自动开始操作。

安装过 GhostPilot 1.2.9 的玩家可以继续使用原来的包，无需重复安装。各关卡独立更新，下载文件可用[校验清单](https://github.com/LeonIdris/PVZ2GE-LevelPilot/releases/download/v1.2.0/SHA256SUMS.txt)核对。

## 幽灵辣椒任务 2

GhostPilot 会根据音乐和各行僵尸的位置调整火力与矿车位置。可以使用游戏自带的加速功能，尽量避免同时手动移动矿车。

第 14 波先停火，等高坚果接敌。巨人举手时移开前排植物，让身后的潜伏芹菜攻击。等冲击波通过后，高坚果再回到原位。1.2.9 调整了这一波的撤退和回位时机。

第 16 波优先清理中路，尽量避免触发第 3 行第 3 列的幽灵辣椒。出怪位置和黄油触发时机会影响结果。

[脚本](mods/GhostPilot/scripts/main.js) · [模组配置](mods/GhostPilot/pack.json)

在仓库根目录运行以下 PowerShell 命令即可单独打包 GhostPilot。

```powershell
Compress-Archive -Path ./mods/GhostPilot/* -DestinationPath ./GhostPilot-1.2.9.zip
```

## 黑暗时代 29

进入关卡后，模组会自动选卡，落卡前再次确认墓碑类型。目标位置和落卡记录保存在游戏本地。已通过 100 轮随机布局模拟，尚未验证实机通关。

## 其他关卡

冰河世界 39 按锁 A 难度设计，过程中会铲除部分向日葵。冰河世界 39 和古埃及 34、35 会在本地记录对局。

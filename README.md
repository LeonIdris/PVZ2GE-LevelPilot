# GhostPilot · 幽灵辣椒任务 2 自动布阵

为《植物大战僵尸 2：Gardendless》制作的 GP-Next 辅助模组。进入幽灵辣椒任务第 2 关后，程序会自动选取传送带卡片、种植并调度矿车，减少连续拖动和快速切换行的操作。

**[下载 GhostPilot 1.2.9 安装包](https://github.com/LeonIdris/PVZ2GE-GhostPilot/releases/download/v1.2.9/GhostPilot-1.2.9.zip)** · [版本说明](https://github.com/LeonIdris/PVZ2GE-GhostPilot/releases/tag/v1.2.9)

## 安装与使用

1. 下载上面的 ZIP，保留压缩格式。GitHub 自动生成的 Source code 压缩包供查看源码使用。
2. 在 GP-Next 模组管理中导入 ZIP，启用 JS Modding。此模组需要受信任脚本权限，请先确认来源。
3. 勾选「幽灵辣椒任务 2 自动布阵」，保存并按提示应用或重启游戏。
4. 手动进入幽灵辣椒任务第 2 关。关内可使用游戏自带的加速功能。运行时尽量避免手动移动矿车，以免干扰自动调度。

想恢复手动操作时，在模组管理中取消勾选并应用即可。

## 关卡策略

- 根据音乐和各行僵尸的位置调整火力与高坚果的撤退时机。
- 第 14 波先停火，等高坚果接敌。巨人举手时撤开前方植物，让身后的潜伏芹菜攻击，冲击波通过后高坚果回位。
- 第 16 波优先清理中路，让第 3 行第 3 列的幽灵辣椒保持未触发，控制植物损失。

1.2.9 已有实机通关记录。出怪位置、黄油触发以及游戏版本差异都可能影响结果。模组仅针对这一关，不修改植物或僵尸属性、存档或胜负条件。

## 源码与打包

脚本入口为 [scripts/main.js](GhostPilot/scripts/main.js)，模组配置见 [pack.json](GhostPilot/pack.json)。从仓库根目录用 PowerShell 打包，确保 pack.json 位于 ZIP 根目录。

```powershell
Compress-Archive -Path ./GhostPilot/* -DestinationPath ./GhostPilot-1.2.9.zip
```

本项目为非官方玩家模组，不包含游戏本体。

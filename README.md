# Text Template Formatter

文本模板格式化工具 —— 基于自定义 DSL 的双向模板引擎，支持从"变量+模板→文本"的**格式化**与"文本+模板→变量"的**反格式化**。

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Vue 3（Composition API，`<script setup>`） |
| 语言 | TypeScript（strict mode） |
| 构建 | Vite 6 |
| 后端 | Vite 内嵌中间件（零依赖后端，无需额外服务器） |
| 存储 | 本地文件系统 `data/presets.json` |

## 项目结构

```
format/
├── data/
│   └── presets.json            # 预设数据持久化文件
├── public/
│   └── favicon.svg
├── src/
│   ├── main.ts                 # 应用入口
│   ├── App.vue                 # 根组件，承载全部业务状态与逻辑
│   ├── types/
│   │   └── index.ts            # 类型定义（Variable, Preset, TemplateSegment 等）
│   ├── composables/
│   │   ├── useFormatter.ts     # 格式化引擎：变量 → 文本
│   │   ├── useUnformatter.ts   # 反格式化引擎：文本 → 变量
│   │   └── usePresets.ts       # 预设 CRUD（REST API 封装）
│   ├── components/
│   │   ├── TemplateEditor.vue  # 带语法高亮的模板编辑器
│   │   ├── VariablePanel.vue   # 变量列表面板（拖拽排序）
│   │   ├── VariableRow.vue     # 单行变量编辑组件
│   │   └── ResultPanel.vue     # 结果展示/输入面板
│   ├── utils/
│   │   ├── parseTemplate.ts    # 模板解析器（词法分析 → 分段数组）
│   │   ├── jsExecutor.ts       # 动态 JS 执行引擎
│   │   ├── escapeRegExp.ts     # 正则转义
│   │   ├── formatNumber.ts     # 数字格式化（小数位、千位分隔符）
│   │   ├── formatDate.ts       # 日期格式化（6 种格式）
│   │   ├── parseDate.ts        # 日期反解析（文本 → ISO）
│   │   ├── findMismatch.ts     # 反格式化失败时的精准定位
│   │   └── placeholderRegex.ts # `${...}` 正则常量
│   └── styles/
│       └── main.css            # 全局样式与 CSS 变量
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts              # Vite 配置（含内嵌 API 中间件）
└── env.d.ts
```

## 模板 DSL 语法

模板支持三类语法结构，构成一套可编程模板语言：

### 1. 变量占位 `${name}`

直接替换为对应变量的格式化值。

```
${施工日期}完成${井号}第${段次}段压裂施工
```

### 2. 可执行输出 `$eo{code}`

运行 JavaScript 代码，其**返回值**（或表达式结果）直接拼接到输出文本中。格式化时生效，反格式化时被忽略。

```
$eo{施工井段下界 + "~" + 施工井段上界}m
$eo{(100 * 低粘滑溜水量 / (低粘滑溜水量 + 中粘滑溜水量 + 高粘滑溜水量)).toFixed(2)}
```

> 代码在沙盒化的 `new Function()` 作用域中执行，仅能访问已声明变量和标准 JS API。

### 3. 可执行输入 `$ei{capture}{code}{target1, target2, ...}`

**仅在反格式化时生效**。从目标文本中捕获一段任意内容，执行 JS 代码处理，将结果赋值给目标变量。

语法分三部分：
- **capture** — 捕获变量名，存储匹配到的原始文本
- **code** — 处理逻辑（JS 表达式或语句）
- **target1, target2, ...** — 计算结果赋值的变量名列表

```
$ei{inputFluidCent}{inputFluidCent}{低粘滑溜水占比}
$ei{inGenePres}{let presRange = inGenePres.split("-"); (Number(presRange[1])+Number(presRange[0]))/2}{中位压力}
```

## 双向工作流

### 格式化（变量 → 文本）

```
模板语法树 (segments) ──→ JS 执行引擎 (new Function) ──→ 格式化文本
                              ↑
                     变量值 + 格式化配置
```

1. 解析模板为分段数组（literal / variable / eo / ei）
2. 将变量转为类型化 JS 值（string → string, number → Number, date → Date）
3. 拼接生成 JS 脚本，通过 `new Function()` 执行
4. 字面量直接拼接、`${var}` 替换为格式化后的字符串、`$eo{code}` 执行拼接返回值、`$ei{...}` 跳过
5. 输出最终文本

### 反格式化（文本 → 变量）

```
模板语法树 (segments) ──→ 正则构造器 ──→ 正则匹配目标文本
                                              ↓
                                    提取捕获组 + $ei 执行
                                              ↓
                                        更新变量值
```

1. 解析模板为分段数组
2. 根据各变量类型生成对应的捕获正则（string → `(.*?)`, number → `(-?[\d,]*\.?\d*)`, date → 对应格式的日期正则）
3. `$eo{...}` 块从正则中移除，`$ei{capture}` 插入 `(.*?)` 捕获组
4. 用锚点（下一个 literal）约束可变部分的匹配范围
5. 匹配成功后执行 `$ei` 块中的 JS 代码，计算派生变量
6. 匹配失败时 `findMismatch` 提供精确的错误定位

### 变量类型与捕获规则

| 类型 | 格式化行为 | 反格式化捕获正则 |
|------|-----------|-----------------|
| `string` | 原样输出 | `(.*?)` |
| `number` | 按小数位+千位分隔符格式化 | `(-?[\d,]*\.?\d*)` |
| `boolean` | 原样输出 | `(true\|false)` |
| `date` | 按选定格式（6 种）格式化 | 匹配对应格式的日期模式 |

## 预设系统

预设是模板+变量配置的快照，支持完整生命周期管理：

| 操作 | 说明 |
|------|------|
| **保存** | 将当前模板和变量存为新预设或更新已有预设 |
| **加载** | 从下拉列表选择并载入预设 |
| **新建** | 清空编辑器开始新预设 |
| **删除** | 删除当前选中的预设 |
| **修改检测** | 下拉列表中标记已修改的预设为"（已修改）" |

预设数据通过 REST API 持久化到 `data/presets.json`：

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/presets` | 获取全部预设 |
| `PUT` | `/api/presets` | 创建或更新预设 |
| `DELETE` | `/api/presets?id=xxx` | 删除指定预设 |
| `POST` | `/api/format` | 服务端格式化/反格式化 |

## 模板编辑器

采用**透明 textarea + 背景高亮层**的叠加技术实现语法高亮：

- 透明 textarea 在上层，处理用户输入和光标
- 高亮 `<div>` 在下层，通过 `v-html` 渲染带 CSS class 的 HTML
- 两层像素级对齐（相同的字体、行高、内边距、换行规则）
- 同步滚动

语法着色方案：

| 颜色 | 标记 |
|------|------|
| 橙色 | `${变量名}` |
| 绿色 | `$eo{...}` 括号 |
| 蓝色 | `$ei{...}` 括号 |
| 灰色 | JS 代码内容 |
| 浅蓝 | 捕获/目标变量名 |

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build

# 预览生产构建
npm run preview
```

开发服务器默认监听 `http://localhost:5173`。API 中间件随 Vite 开发服务器自动启动，无需额外配置。

## 设计要点

**安全性**：`$eo`/`$ei` 中的 JS 代码在 `new Function()` 创建的沙盒作用域中执行，仅能访问模板中声明的变量和标准 JavaScript API，无法访问 `window`、`document` 或 Node.js 全局对象。

**错误处理**：所有 JS 执行都包裹在 try/catch 中，编译错误和运行时错误分别捕获并展示给用户。反格式化失败时，`findMismatch` 算法逐字符比对模板与目标文本，精确定位不匹配位置。

**类型系统**：变量不仅有原始值（string），还有显示类型（number/date/boolean）和显示设置（小数位、日期格式等）。格式化时按显示设置输出，反格式化时按类型的捕获正则匹配。

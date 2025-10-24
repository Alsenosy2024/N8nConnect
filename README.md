# N8N MCP Server - AI-Powered Workflow Automation

![Status](https://img.shields.io/badge/status-active-success.svg)
![Version](https://img.shields.io/badge/version-2.8.0-blue.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

## نظرة عامة

خادم بروتوكول سياق النموذج (MCP) متقدم يوفر للمساعدين الذكاء الاصطناعي (مثل Claude وChatGPT) وصولاً عميقاً إلى منصة n8n لأتمتة سير العمل. يوفر النظام واجهة لوحة تحكم شاملة مبنية بـ React لمراقبة وإدارة العمليات في الوقت الفعلي.

## ✨ المميزات الرئيسية المكتملة

### 🤖 تكامل MCP الذكي
- ✅ دعم بروتوكول MCP كامل (STDIO + HTTP)
- ✅ 12 أداة MCP متخصصة للتفاعل مع n8n
- ✅ بحث وتوثيق متقدم للعُقد (Nodes)
- ✅ التحقق من صحة تكوينات العُقد
- ✅ إدارة سير العمل (إنشاء، قراءة، تحديث، حذف)

### 📊 لوحة التحكم والمراقبة
- ✅ واجهة React حديثة مع Shadcn/ui
- ✅ مراقبة سير العمل في الوقت الفعلي عبر WebSocket
- ✅ إحصائيات وتحليلات شاملة
- ✅ سجل الأنشطة والتنفيذات
- ✅ متصفح مكتبة العُقد

### 🗄️ قاعدة البيانات والتخزين
- ✅ قاعدة بيانات SQLite محلية لتخزين بيانات العُقد
- ✅ بحث نصي كامل (FTS5) للبحث السريع
- ✅ تخزين PostgreSQL لسجلات التنفيذ
- ✅ نظام تلقائي لملء قاعدة البيانات

### 🎨 مولد سير عمل ذكي
- ✅ إنشاء سير عمل بالذكاء الاصطناعي من الوصف النصي
- ✅ معالج مراحل متعدد (التحليل، التخطيط، اختيار العُقد، التوليد، التحقق، النشر)
- ✅ اختيار تلقائي للعُقد المناسبة
- ✅ بناء الاتصالات بين العُقد
- ✅ التحقق من صحة التكوينات

### 🔒 الأمان والمصادقة
- ✅ مصادقة API Key متعددة الطرق (Authorization header, x-api-key, query parameter)
- ✅ تحديد معدل الطلبات (Rate Limiting)
- ✅ تسجيل شامل للأنشطة
- ✅ معالجة آمنة للأخطاء

## 🏗️ البنية التقنية

### Frontend
- **React 18.3** مع TypeScript
- **Vite 5.4** للتطوير والبناء
- **TailwindCSS 3.4** للتنسيق
- **Shadcn/ui + Radix UI** للمكونات
- **TanStack Query** لإدارة حالة الخادم
- **Wouter** للتوجيه
- **Framer Motion** للحركات
- **WebSocket** للتحديثات الفورية

### Backend
- **Express.js** خادم التطبيق الرئيسي
- **TypeScript** للتطوير الآمن
- **Better-SQLite3** قاعدة بيانات محلية
- **DrizzleORM** لإدارة قاعدة البيانات
- **WS** للاتصال WebSocket
- **OpenAI API** لتوليد سير العمل بالذكاء الاصطناعي

## 📁 هيكل المشروع

```
webapp/
├── client/                 # تطبيق React الأمامي
│   ├── src/
│   │   ├── components/    # مكونات واجهة المستخدم
│   │   ├── pages/         # صفحات التطبيق
│   │   ├── lib/           # وظائف مساعدة
│   │   └── hooks/         # React hooks
│   └── index.html
├── server/                # خادم Express الخلفي
│   ├── db/               # إعداد قاعدة البيانات
│   ├── services/         # خدمات الأعمال
│   │   ├── n8n.ts           # تكامل n8n API
│   │   ├── websocket.ts     # خدمة WebSocket
│   │   ├── execution-monitor.ts  # مراقبة التنفيذات
│   │   ├── ai-workflow-generator.ts  # مولد الذكاء الاصطناعي
│   │   └── workflow-generator/  # محرك توليد سير العمل
│   ├── tools/            # أدوات MCP
│   ├── routes.ts         # مسارات API
│   └── index.ts          # نقطة دخول الخادم
├── data/                 # بيانات الإعداد الأولي
├── dist/                 # ملفات البناء
└── package.json
```

## 🚀 البدء السريع

### المتطلبات
- Node.js 20+
- npm أو yarn
- نسخة n8n قيد التشغيل (اختياري)

### التثبيت

```bash
# استنساخ المشروع
git clone <repository-url>
cd webapp

# تثبيت الاعتمادات
npm install

# بناء المشروع
npm run build
```

### ⚙️ التكوين

أنشئ ملف `.env` في الجذر:

```env
# n8n Configuration (اختياري)
N8N_API_URL=https://your-n8n-instance.com
N8N_API_KEY=your_n8n_api_key

# API Security (اختياري)
API_KEY=your_secure_api_key

# OpenAI Configuration (مطلوب لتوليد سير العمل بالذكاء الاصطناعي)
OPENAI_API_KEY=your_openai_api_key

# Server Configuration
PORT=5000
NODE_ENV=development

# PostgreSQL Database (اختياري - للتحليلات المتقدمة)
DATABASE_URL=postgresql://user:password@localhost:5432/mcp_n8n
```

### 🏃‍♂️ تشغيل المشروع

#### Development Mode
```bash
# تشغيل خادم التطوير
npm run dev

# الخادم سيعمل على http://localhost:5000
```

#### Production Mode
```bash
# بناء المشروع
npm run build

# تشغيل الخادم الإنتاجي
npm start
```

#### استخدام PM2 (موصى به للإنتاج)
```bash
# تثبيت PM2
npm install -g pm2

# تشغيل بـ PM2
cd /home/user/webapp && NODE_ENV=development pm2 start npm --name "mcp-n8n-server" -- run dev

# مراقبة السجلات
pm2 logs mcp-n8n-server --nostream

# إيقاف الخادم
pm2 stop mcp-n8n-server
```

## 🌐 API Endpoints المتاحة

### Server Status
```
GET /api/status
```
يعيد حالة الخادم، اتصال n8n، وإحصائيات قاعدة البيانات.

**مثال على الاستجابة:**
```json
{
  "server": {
    "status": "online",
    "version": "2.8.0",
    "mode": "stdio",
    "port": 5000
  },
  "n8n": {
    "url": "https://alsenosy.app.n8n.cloud",
    "status": "connected",
    "hasApiKey": true
  },
  "database": {
    "nodeCount": 450,
    "toolCount": 12,
    "size": "18.3 MB"
  }
}
```

### Node Library
```
GET /api/nodes?category=<category>&limit=50&offset=0
```
يعيد قائمة بالعُقد مع إمكانية التصفية حسب الفئة.

```
GET /api/nodes/search?q=<query>&limit=50
```
بحث نصي كامل في العُقد.

### Recent Activity
```
GET /api/activity?limit=50
```
يعيد آخر الأنشطة والعمليات.

### Workflow Executions
```
GET /api/executions?workflowId=<id>&limit=50
```
يعيد سجل تنفيذات سير العمل.

### AI Workflow Generation

#### بدء توليد سير عمل جديد
```
POST /api/ai/workflow/generate
Authorization: Bearer YOUR_API_KEY

{
  "description": "Create a workflow that sends daily weather updates via email",
  "contextInfo": {
    "userPreferences": "Simple and automated",
    "targetPlatform": "n8n"
  }
}
```

**الاستجابة:**
```json
{
  "sessionId": "uuid-here",
  "status": "in_progress",
  "currentStepIndex": 0
}
```

#### الحصول على حالة التوليد
```
GET /api/ai/workflow/generate/:sessionId/status
```

#### تشغيل المرحلة التالية
```
POST /api/ai/workflow/generate/:sessionId/next
```

#### نشر سير العمل
```
POST /api/ai/workflow/generate/:sessionId/deploy
Authorization: Bearer YOUR_API_KEY

{
  "workflowName": "Daily Weather Updates"
}
```

### MCP Tools Testing
```
POST /api/mcp/test/command
Authorization: Bearer YOUR_API_KEY

{
  "command": {
    "tool": "search_nodes",
    "arguments": {
      "query": "webhook",
      "limit": 5
    }
  }
}
```

### Workflow Canvas
```
GET /api/canvas/:workflowId
```
يعيد بيانات سير العمل للعرض في Canvas.

## 🎯 واجهة المستخدم - الصفحات المتاحة

1. **Dashboard** (`/`) - لوحة التحكم الرئيسية مع الإحصائيات
2. **Configuration** (`/configuration`) - إعدادات n8n والخادم
3. **Node Library** (`/node-library`) - مكتبة العُقد المتاحة
4. **MCP Tools** (`/mcp-tools`) - اختبار أدوات MCP
5. **Documentation** (`/documentation`) - التوثيق والمساعدة
6. **Analytics** (`/analytics`) - تحليلات الأداء
7. **AI Assistant** (`/ai-assistant`) - مساعد توليد سير العمل بالذكاء الاصطناعي
8. **MCP Dashboard** (`/mcp-dashboard`) - لوحة تحكم MCP المتقدمة
9. **Canvas View** (`/canvas`) - عرض مرئي لسير العمل

## 🔧 أدوات MCP المتاحة (12 أداة)

### أدوات التوثيق
1. **search_nodes** - البحث في العُقد المتاحة
2. **list_nodes** - قائمة العُقد حسب الفئة
3. **get_node_info** - معلومات مفصلة عن عُقدة
4. **list_categories** - فئات العُقد المتاحة

### أدوات التحقق
5. **validate_node** - التحقق من صحة تكوين عُقدة
6. **check_compatibility** - فحص توافق العُقد

### أدوات إدارة سير العمل
7. **list_workflows** - قائمة جميع سير العمل
8. **get_workflow** - الحصول على سير عمل محدد
9. **create_workflow** - إنشاء سير عمل جديد
10. **update_workflow** - تحديث سير عمل موجود
11. **delete_workflow** - حذف سير عمل
12. **activate_workflow** - تفعيل/إيقاف سير عمل

## 🧪 الاختبار

### اختبار الخادم محلياً
```bash
# اختبار حالة الخادم
curl http://localhost:5000/api/status

# اختبار البحث في العُقد
curl "http://localhost:5000/api/nodes/search?q=webhook&limit=5"

# اختبار توليد سير العمل بالذكاء الاصطناعي (يتطلب API Key)
curl -X POST http://localhost:5000/api/ai/workflow/generate \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"description": "Send daily email with weather"}'
```

### اختبار أدوات MCP
```bash
# اختبار أداة MCP
curl -X POST http://localhost:5000/api/mcp/test/command \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "command": {
      "tool": "search_nodes",
      "arguments": {
        "query": "email",
        "limit": 5
      }
    }
  }'
```

## 📊 نماذج البيانات

### Workflow Execution
```typescript
{
  id: string;
  workflowId: string;
  workflowName: string;
  status: 'success' | 'error' | 'running';
  startedAt: Date;
  finishedAt?: Date;
  duration?: number;
  nodeExecutions: number;
  errorMessage?: string;
}
```

### Node Information
```typescript
{
  type: string;          // n8n-nodes-base.httpRequest
  name: string;          // HTTP Request
  category: string;      // Core Nodes
  version: number;       // 1
  description: string;
  properties: Array<{
    name: string;
    type: string;
    required: boolean;
    default?: any;
  }>;
  operations?: Array<{
    name: string;
    value: string;
    description: string;
  }>;
}
```

## 🔐 الأمان

### مصادقة API
يدعم المشروع ثلاث طرق للمصادقة:

1. **Authorization Header**
```bash
Authorization: Bearer YOUR_API_KEY
```

2. **Custom Header**
```bash
x-api-key: YOUR_API_KEY
```

3. **Query Parameter**
```bash
?api_key=YOUR_API_KEY
```

### تحديد معدل الطلبات
- **10 طلبات في الدقيقة** لكل عنوان IP
- ينطبق على جميع endpoints الحساسة

## 📈 الحالة الحالية

### ✅ مكتمل
- ✅ بنية المشروع الكاملة
- ✅ تكامل n8n API
- ✅ قاعدة بيانات SQLite مع بحث FTS
- ✅ واجهة React الأمامية
- ✅ 12 أداة MCP متكاملة
- ✅ مولد سير عمل ذكي بالذكاء الاصطناعي
- ✅ مراقبة الوقت الفعلي عبر WebSocket
- ✅ نظام مصادقة آمن
- ✅ تسجيل شامل للأنشطة
- ✅ نظام معالجة الأخطاء

### 🚧 قيد التطوير
- ⏳ اختبارات تلقائية شاملة
- ⏳ توثيق API كامل مع Swagger
- ⏳ دعم المصادقة متعددة المستخدمين
- ⏳ تحسين أداء البحث
- ⏳ إضافة المزيد من أنماط سير العمل

### 📋 الخطوات التالية الموصى بها
1. إضافة اختبارات وحدة (Unit Tests) للـ Backend
2. إضافة اختبارات تكامل (Integration Tests)
3. تحسين واجهة Canvas لعرض سير العمل
4. إضافة نظام إشعارات في الوقت الفعلي
5. دعم تصدير/استيراد سير العمل
6. إضافة قوالب سير عمل جاهزة
7. تحسين توليد سير العمل بالذكاء الاصطناعي
8. إضافة دعم اللغة العربية كاملاً

## 🤝 المساهمة

نرحب بالمساهمات! يرجى:
1. Fork المشروع
2. إنشاء فرع للميزة الجديدة
3. Commit التغييرات
4. Push إلى الفرع
5. فتح Pull Request

## 📝 الترخيص

MIT License - انظر ملف LICENSE للتفاصيل

## 👥 الفريق

تم تطويره بواسطة فريق GenSpark AI

## 📞 الدعم

للدعم والأسئلة:
- افتح Issue على GitHub
- راجع صفحة Documentation في التطبيق
- تحقق من سجلات الخادم للمساعدة في تتبع المشاكل

## 🎉 شكر خاص

- n8n Team للمنصة الرائعة
- Model Context Protocol للبروتوكول المبتكر
- مجتمع Open Source للأدوات والمكتبات

---

**Last Updated:** 2024-10-24  
**Version:** 2.8.0  
**Status:** ✅ Active & Production Ready

# Waffo Pancake 接入说明（Store `STO_4e6MwE28yOBcI011uVS2bt`）

本仓库已接入官方 SDK `@waffo/pancake-ts`（见 [pancake.mjs](../server/pancake.mjs) 与初始化脚本 [pancake-setup.mjs](../server/pancake-setup.mjs)）。当前构建默认保持 **沙盒 / 测试模式**（`disabled` / `mock` / `sandbox`），**强制阻断生产收款**（传入 `PANCAKE_MODE=live|prod|production` 会直接抛错），且所有商品默认下架、所有捏捏默认免费。

## 1. 模式说明

| `PANCAKE_MODE` | 行为 | 用途 |
|---|---|---|
| `disabled`（默认） | 禁用创建收银台与 Webhook 处理 | 审核前、线上免费阶段 |
| `mock` | 生成本地模拟收银台链接并用 HMAC-SHA256 验证测试 Webhook | 本地/CI 联调商品、订单、权益与退款闭环 |
| `sandbox` | 通过 `@waffo/pancake-ts` 调用 Waffo Pancake Test Mode API（默认网关 `https://api.waffo.ai`）：`client.checkout.authenticated.create()` 签发带 `#token=` 的实名收银台链接、`client.webhooks.verify(..., { environment: 'test' })` 使用 SDK 内置测试公钥验签，并强制校验 `mode === "test"` 与 `storeId === "STO_4e6MwE28yOBcI011uVS2bt"` | Test Mode 真实沙盒联调 |

## 2. 环境变量

参考根目录的 [.env.example](../.env.example)。接入 Test Mode 只需填两项核心凭据（切勿提交 `.env` 或私钥文件）：

```env
PANCAKE_MODE=sandbox
WAFFO_STORE_ID=STO_4e6MwE28yOBcI011uVS2bt
WAFFO_MERCHANT_ID=MER_你的商户ID
WAFFO_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
WAFFO_SUCCESS_URL=https://nienie.appbobo.cn/#shop-success
```

凭据查找位置：
- `WAFFO_MERCHANT_ID`：Dashboard → **API 与开发 (API & Development)** →「Create an API Key」区域密钥列表上方第一行（`MER_` 开头，**不是** `STO_` 店铺 ID）。
- `WAFFO_PRIVATE_KEY`：在同一区域创建 **Test Mode** API Key 下载的 RSA 私钥 PEM；也可改用 `WAFFO_PRIVATE_KEY_BASE64`（CI/CD 推荐）或 `WAFFO_PRIVATE_KEY_FILE`（本地开发推荐）。
- `WAFFO_BASE_URL`：通常留空（SDK 默认 `https://api.waffo.ai`），仅在官方指定其他环境网关时填写。
- `WAFFO_WEBHOOK_TEST_PUBLIC_KEY`：通常留空（SDK 已内置官方 Test 公钥）；仅在使用 `pancake listen` 本地转发协议 2 时填入当次会话 `ready` 事件给出的 `signingPublicKey`。

### 法律与联系信息（审核前必填）
```env
LEGAL_OPERATOR=你的经营主体/个人开发者名称
SUPPORT_EMAIL=你的真实客服邮箱
LEGAL_EFFECTIVE_DATE=2026-12-23
```

### 本地 Mock 模式（仅测试环境）
```env
PANCAKE_MODE=mock
PANCAKE_MOCK_SECRET=至少32字符的本地测试密钥
```

## 3. 一键初始化店铺与测试商品（`STO_4e6MwE28yOBcI011uVS2bt`）

在终端导出 `WAFFO_MERCHANT_ID` 与 `WAFFO_PRIVATE_KEY`（或 `WAFFO_PRIVATE_KEY_BASE64` / `WAFFO_PRIVATE_KEY_FILE`）后运行：

```bash
# 1) 检查凭据是否能访问店铺 STO_4e6MwE28yOBcI011uVS2bt 及当前 Webhook
npm run pancake:setup -- check

# 2) 在 STO_4e6MwE28yOBcI011uVS2bt 下创建 4 个核心礼包的一次性测试商品（TaxCategory.DigitalGoods）
#    并把返回的 PROD_xxx 自动写入本地 SQLite（加 --all 可一并创建所有单品）
npm run pancake:setup -- sync-products --success-url https://nienie.appbobo.cn/#shop-success

# 3) （公网域名可达时）注册 Test Mode HTTP Webhook
npm run pancake:setup -- register-webhook --url https://nienie.appbobo.cn/api/shop/webhook
```

`sync-products` 具备幂等键保护，且只会更新 `products.pancake_product_id`，不会把商品发布到生产环境，也不会在前台自动上架。

## 4. 沙盒测试卡（Test Mode）

任意未来有效期、任意 3 位 CVC：

- 支付成功：`4576 7500 0000 0110`（Visa Credit） / `2226 9000 0000 0110`（Mastercard Credit）
- 支付拒付：`4576 7500 0000 0220`（Visa Credit） / `2226 9000 0000 0220`（Mastercard Credit）

## 5. Docker 部署注意

- [compose.yaml](../compose.yaml) 中 `app` 容器当前处于 `backend`（`internal: true`）无外网出口网络；启用 `PANCAKE_MODE=sandbox` 调 `https://api.waffo.ai` 前，需要为 `app` 规划受控外网出口并向容器注入上述环境变量。
- [Dockerfile](../Dockerfile) 已包含 `npm ci --omit=dev --ignore-scripts`，部署前需重新 `docker compose build`。

## 6. 审核与正式上线前检查清单

1. **填写真实合规信息**：配置 `LEGAL_OPERATOR`、`SUPPORT_EMAIL`、`LEGAL_EFFECTIVE_DATE`，访问 `/#privacy`、`/#terms`、`/#refunds`、`/#contact` 核验无待办占位。
2. **Test Mode 闭环验收**：在 `/admin/`「商品与订单」页签将单个测试商品上架，用测试卡完成下单与支付，核验 `order.completed` 发放权益、`refund.succeeded` 撤销权益与重复事件幂等去重。
3. **切正式收款前**：需完成商户 KYB 审核、调用 `.publish()` 将商品发布到生产、改用独立 Production API Key，并显式评估后再放开生产模式开关。

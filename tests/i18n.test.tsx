import { test } from "node:test";
import assert from "node:assert/strict";
import { translate } from "../src/lib/i18n";

test("English and Chinese interface labels use the same stable keys", () => {
  for (const [english, chinese] of [
    ["Quotations", "报价单"],
    ["Invoices", "发票"],
    ["Installation / site address", "安装 / 现场地址"],
    ["GST inclusive", "已含 GST"],
    ["Save draft", "保存草稿"],
    ["Switch to light mode", "切换至浅色模式"],
  ]) {
    assert.equal(translate("en", english), english);
    assert.equal(translate("zh-CN", english), chinese);
  }
});

test("translated messages preserve document values without treating them as translation keys", () => {
  const values = { v0: "INV-1001", v1: "Company {v0} / 李先生" };
  assert.equal(
    translate("zh-CN", "{v0} for {v1}", values),
    "Company {v0} / 李先生的INV-1001",
  );
  assert.equal(
    translate("en", "{v0} for {v1}", values),
    "INV-1001 for Company {v0} / 李先生",
  );
  assert.equal(
    translate("zh-CN", "10 Example Street, Auckland"),
    "10 Example Street, Auckland",
  );
  assert.equal(translate("zh-CN", undefined), "");
  assert.equal(translate("zh-CN", "  Save draft  "), " 保存草稿 ");
});

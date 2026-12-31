import { definePlugin } from "@oxlint/plugins";

import {
  noArrayFilterMap,
  noConditionalEmptyObjectSpread,
  noReflectApply,
  noReflectGet,
  noRuntimeTypeof,
  noSilentCatch,
} from "./rules/runtime-safety.ts";
import {
  noObjectParameters,
  noRecordGuard,
  noUnknownParameters,
  noUnknownReturns,
  noUnknownTypeAliases,
  noUnsafeDictionaryType,
} from "./rules/type-safety.ts";

export default definePlugin({
  meta: { name: "pi" },
  rules: {
    "no-array-filter-map": noArrayFilterMap,
    "no-conditional-empty-object-spread": noConditionalEmptyObjectSpread,
    "no-object-parameters": noObjectParameters,
    "no-record-guard": noRecordGuard,
    "no-reflect-apply": noReflectApply,
    "no-reflect-get": noReflectGet,
    "no-runtime-typeof": noRuntimeTypeof,
    "no-silent-catch": noSilentCatch,
    "no-unknown-parameters": noUnknownParameters,
    "no-unknown-returns": noUnknownReturns,
    "no-unknown-type-aliases": noUnknownTypeAliases,
    "no-unsafe-dictionary-type": noUnsafeDictionaryType,
  },
});

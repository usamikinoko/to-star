import { createMemo, createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import {
  getDefaultBaseUrl,
} from "../config/providerOptions";
import {
  createProvider,
  fetchAvailableModels,
  testProviderModel,
  updateProvider,
} from "../services/providerService";
import type {
  ModelTestState,
  ProviderConfig,
  ProviderFormDraft,
  ProviderFormErrors,
  ProviderModelFormItem,
  RemoteModel,
} from "../types/provider.types";
import {
  createEmptyErrors,
  createEmptyModelRow,
  createEmptyProviderDraft,
  draftToProviderInput,
  hasFormErrors,
  isHttpUrl,
  providerToDraft,
  validateProviderForm,
} from "../utils/providerValidation";
import { ModelSelectionModal } from "./ModelSelectionModal";
import { ProviderFormFields } from "./ProviderFormFields";
import { ProviderModelsSection } from "./ProviderModelsSection";

type ProviderConfigModalProps = {
  provider: ProviderConfig | null;
  existingProviders: ProviderConfig[];
  onClose: () => void;
  onSaved: (provider: ProviderConfig) => void;
  onRequestDelete: (provider: ProviderConfig) => void;
};

export const ProviderConfigModal = (props: ProviderConfigModalProps) => {
  const [draft, setDraft] = createSignal<ProviderFormDraft>(
    props.provider ? providerToDraft(props.provider) : createEmptyProviderDraft(),
  );
  const [errors, setErrors] = createSignal<ProviderFormErrors>(createEmptyErrors());
  const [formError, setFormError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [fetchingModels, setFetchingModels] = createSignal(false);
  const [fetchError, setFetchError] = createSignal<string | null>(null);
  const [remoteModels, setRemoteModels] = createSignal<RemoteModel[]>([]);
  const [modelPickerOpen, setModelPickerOpen] = createSignal(false);
  const [testStates, setTestStates] = createSignal<Record<string, ModelTestState>>({});

  const isEdit = () => Boolean(props.provider);
  const otherProviderIds = createMemo(() =>
    props.existingProviders
      .filter((provider) => provider.id !== props.provider?.id)
      .map((provider) => provider.id),
  );

  const updateDraft = (patch: Partial<ProviderFormDraft>) => {
    setFormError(null);

    if (patch.protocol !== undefined || patch.baseUrl !== undefined || patch.apiKey !== undefined) {
      setFetchError(null);
      setTestStates({});
    }

    setDraft((previous) => {
      if (patch.protocol && patch.protocol !== previous.protocol) {
        const previousDefault = getDefaultBaseUrl(previous.protocol);
        const nextDefault = getDefaultBaseUrl(patch.protocol);
        const baseUrl =
          !previous.baseUrl.trim() || previous.baseUrl.trim() === previousDefault
            ? nextDefault
            : previous.baseUrl;

        return { ...previous, ...patch, baseUrl };
      }

      return { ...previous, ...patch };
    });

    setErrors((previous) => ({
      ...previous,
      providerId: patch.id !== undefined ? undefined : previous.providerId,
      name: patch.name !== undefined ? undefined : previous.name,
      baseUrl:
        patch.baseUrl !== undefined || patch.protocol !== undefined
          ? undefined
          : previous.baseUrl,
    }));
  };

  const addModelRow = () => {
    setDraft((previous) => ({
      ...previous,
      models: [...previous.models, createEmptyModelRow()],
    }));
  };

  const removeModelRow = (key: string) => {
    setDraft((previous) => ({
      ...previous,
      models: previous.models.filter((model) => model.key !== key),
    }));
    setErrors((previous) => {
      const nextRows = { ...previous.modelRows };
      delete nextRows[key];
      return { ...previous, modelRows: nextRows };
    });
    setTestStates((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const updateModelRow = (key: string, patch: Partial<ProviderModelFormItem>) => {
    setDraft((previous) => ({
      ...previous,
      models: previous.models.map((model) =>
        model.key === key ? { ...model, ...patch } : model,
      ),
    }));
    setErrors((previous) => {
      const currentRow = previous.modelRows[key];

      if (!currentRow) {
        return previous;
      }

      const nextRow = { ...currentRow };

      if (patch.id !== undefined) {
        delete nextRow.id;
      }

      if (patch.displayName !== undefined) {
        delete nextRow.displayName;
      }

      if (patch.contextWindowK !== undefined) {
        delete nextRow.contextWindow;
      }

      if (patch.maxOutputTokensK !== undefined) {
        delete nextRow.maxOutputTokens;
      }

      const nextRows = { ...previous.modelRows };

      if (Object.keys(nextRow).length > 0) {
        nextRows[key] = nextRow;
      } else {
        delete nextRows[key];
      }

      return { ...previous, modelRows: nextRows };
    });

    if (patch.id !== undefined) {
      setTestStates((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    }
  };

  const validateConnection = () => {
    const current = draft();

    if (!current.baseUrl.trim() || !isHttpUrl(current.baseUrl.trim())) {
      updateDraft({ baseUrl: current.baseUrl });
      setErrors((previous) => ({
        ...previous,
        baseUrl: "请输入有效的 http(s) 地址",
      }));
      return false;
    }

    return true;
  };

  const handleFetchModels = async () => {
    if (!validateConnection()) {
      return;
    }

    const current = draft();
    setFetchingModels(true);
    setFetchError(null);

    try {
      const models = await fetchAvailableModels({
        protocol: current.protocol,
        baseUrl: current.baseUrl.trim(),
        apiKey: current.apiKey.trim(),
      });
      setRemoteModels(models);
      setModelPickerOpen(true);
    } catch (error) {
      setFetchError(getErrorMessage(error));
    } finally {
      setFetchingModels(false);
    }
  };

  const handleModelsSelected = (selectedModels: RemoteModel[]) => {
    setDraft((previous) => {
      const existing = new Set(previous.models.map((model) => model.id.trim()));
      const additions = selectedModels
        .filter((model) => !existing.has(model.id))
        .map<ProviderModelFormItem>((model) => ({
          ...createEmptyModelRow(),
          id: model.id,
          displayName: model.displayName || model.id,
        }));

      return { ...previous, models: [...previous.models, ...additions] };
    });
    setModelPickerOpen(false);
  };

  const handleTestModel = async (key: string) => {
    const current = draft();
    const row = current.models.find((model) => model.key === key);

    if (!row) {
      return;
    }

    if (!row.id.trim()) {
      setTestStates((previous) => ({
        ...previous,
        [key]: { status: "error", message: "请输入模型 ID" },
      }));
      return;
    }

    if (!current.baseUrl.trim() || !isHttpUrl(current.baseUrl.trim())) {
      setTestStates((previous) => ({
        ...previous,
        [key]: { status: "error", message: "请输入有效的 API 地址" },
      }));
      return;
    }

    setTestStates((previous) => ({
      ...previous,
      [key]: { status: "testing" },
    }));

    try {
      const result = await testProviderModel({
        protocol: current.protocol,
        baseUrl: current.baseUrl.trim(),
        apiKey: current.apiKey.trim(),
        modelId: row.id.trim(),
      });
      setTestStates((previous) => ({
        ...previous,
        [key]: { status: "success", message: `可用 · ${result.latencyMs}ms` },
      }));
    } catch (error) {
      setTestStates((previous) => ({
        ...previous,
        [key]: { status: "error", message: `不可用：${getErrorMessage(error)}` },
      }));
    }
  };

  const handleSubmit = async () => {
    const current = draft();
    const nextErrors = validateProviderForm(current, otherProviderIds());
    setErrors(nextErrors);
    setFormError(null);

    if (hasFormErrors(nextErrors)) {
      return;
    }

    setSaving(true);

    try {
      const input = draftToProviderInput(current);
      const saved = props.provider
        ? await updateProvider(props.provider.id, input)
        : await createProvider(input);
      props.onSaved(saved);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && !saving()) {
      props.onClose();
    }
  };

  return (
    <>
      <Modal
        open={true}
        onOpenChange={handleOpenChange}
        title={isEdit() ? "编辑提供商" : "新增提供商"}
        class="max-w-[760px]"
        footerLeft={
          <Show when={props.provider}>
            {(provider) => (
              <Button
                variant="ghost"
                disabled={saving()}
                onClick={() => props.onRequestDelete(provider())}
                class="h-8 px-3 text-[13px] text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                删除提供商
              </Button>
            )}
          </Show>
        }
        footerRight={
          <>
            <Button
              variant="outline"
              disabled={saving()}
              onClick={props.onClose}
              class="h-8 px-4 text-[13px]"
            >
              取消
            </Button>
            <Button
              disabled={saving()}
              onClick={handleSubmit}
              class="h-8 px-4 text-[13px]"
            >
              {saving() ? "保存中..." : "确认"}
            </Button>
          </>
        }
      >
        <Show when={formError()}>
          <div class="mb-4 rounded-[4px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] leading-5 text-destructive">
            {formError()}
          </div>
        </Show>
        <div class="flex flex-col gap-6">
          <ProviderFormFields
            draft={draft()}
            errors={errors()}
            idLocked={isEdit()}
            onFieldChange={updateDraft}
          />
          <ProviderModelsSection
            models={draft().models}
            errors={errors().modelRows}
            generalError={errors().models}
            fetchError={fetchError() ?? undefined}
            fetchingModels={fetchingModels()}
            testStates={testStates()}
            onFetchModels={handleFetchModels}
            onAddModel={addModelRow}
            onRemoveModel={removeModelRow}
            onModelChange={updateModelRow}
            onTestModel={handleTestModel}
          />
        </div>
      </Modal>
      <ModelSelectionModal
        open={modelPickerOpen()}
        models={remoteModels()}
        existingIds={draft()
          .models.map((model) => model.id.trim())
          .filter(Boolean)}
        onClose={() => setModelPickerOpen(false)}
        onConfirm={handleModelsSelected}
      />
    </>
  );
};

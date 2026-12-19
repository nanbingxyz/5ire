import { Button, Field, Input, Menu, MenuItem, MenuList, MenuPopover, MenuTrigger } from "@fluentui/react-components";
import { ChevronDownRegular } from "@fluentui/react-icons";
import { ERROR_MODEL } from "consts";
import type { IChat, IChatContext } from "intellichat/types";
import { find } from "lodash";
import Mousetrap from "mousetrap";
import type { IChatModelConfig, IChatProviderConfig } from "providers/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Spinner from "renderer/components/Spinner";
import ToolStatusIndicator from "renderer/components/ToolStatusIndicator";
import { captureException } from "renderer/logging";
import useChatStore from "stores/useChatStore";
import useProviderStore from "stores/useProviderStore";

const MAX_MODELS = 15;

function getProviderSignature(chatId: string, provider?: IChatProviderConfig): string {
  if (!provider) return chatId;
  const modelsKey = (provider.models || [])
    .map((m) => `${m.id}:${m.name}:${Boolean(m.disabled)}:${Boolean(m.isDefault)}`)
    .join(",");
  return `${chatId}\0${provider.name}\0${provider.apiBase ?? ""}\0${provider.apiKey ?? ""}\0${provider.modelsEndpoint ?? ""}\0${modelsKey}`;
}

export default function ModelCtrl({ chat, ctx }: { chat: IChat; ctx: IChatContext }) {
  const { t } = useTranslation();
  const editStage = useChatStore((state) => state.editStage);
  const { getAvailableProviders, getModels } = useProviderStore();
  const providers = getAvailableProviders();
  const activeProvider = ctx.getProvider();
  const [query, setQuery] = useState("");
  const [curProvider, setCurProvider] = useState<IChatProviderConfig | undefined>(() => ctx.getProvider());
  const [curModel, setCurModel] = useState<IChatModelConfig | undefined>(() => ctx.getModel());
  const [models, setModels] = useState<IChatModelConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [menuModelOpen, setMenuModelOpen] = useState(false);
  const [menuProviderOpen, setMenuProviderOpen] = useState(false);
  const abortController = useRef<AbortController | null>(null);
  const requestedProviderSigRef = useRef<string>("");
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;

  const providerSignature = useMemo(() => getProviderSignature(chat.id, activeProvider), [chat.id, activeProvider]);

  const filteredModels = useMemo(() => {
    return models
      .filter((model) => {
        if (query.trim() === "") {
          return true;
        }
        const searchTerm = query.toLowerCase();
        return model.name.toLowerCase().includes(searchTerm) || model.label?.toLowerCase().includes(searchTerm);
      })
      .splice(0, MAX_MODELS);
  }, [query, models]);

  const loadModels = useCallback(
    async (provider: IChatProviderConfig, targetSignature: string) => {
      abortController.current?.abort();
      const controller = new AbortController();
      abortController.current = controller;
      const { signal } = controller;
      requestedProviderSigRef.current = targetSignature;
      setLoading(true);
      const restoreSelection = () => {
        const currentProvider = ctxRef.current.getProvider();
        requestedProviderSigRef.current = currentProvider ? getProviderSignature(chat.id, currentProvider) : "";
        setCurProvider(currentProvider);
        setCurModel(ctxRef.current.getModel());
        setLoading(false);
      };
      try {
        const $models = await getModels(provider, { signal });
        if (signal.aborted) return;
        const defaultModel = find($models, { isDefault: true }) || $models[0];
        const ctxProvider = ctxRef.current.getProvider();
        const ctxModel = ctxRef.current.getModel();
        if (!defaultModel || defaultModel.name === ERROR_MODEL) {
          if (ctxProvider?.name === provider.name) {
            setModels([]);
          }
          restoreSelection();
          return;
        }
        setModels($models);
        if (ctxProvider?.name === provider.name) {
          const $model = find($models, { name: ctxModel?.name });
          setCurProvider(provider);
          if ($model) {
            setCurModel($model);
          } else if (ctxModel?.name) {
            // A changed key can hide the saved model. Keep the actual selection
            // visible until the user chooses a replacement.
            setCurModel(ctxModel);
          } else {
            setCurModel(defaultModel);
            editStage(chat.id, {
              provider: provider.name,
              model: defaultModel.name,
            });
          }
        } else {
          setCurProvider(provider);
          setCurModel(defaultModel);
          editStage(chat.id, {
            provider: provider.name,
            model: defaultModel.name,
          });
        }
        setLoading(false);
      } catch (err: unknown) {
        if (signal.aborted || (err as { name?: string })?.name === "AbortError") {
          return;
        }
        captureException(err as Error);
        if (ctxRef.current.getProvider()?.name === provider.name) {
          setModels([]);
        }
        restoreSelection();
      }
    },
    [chat.id, editStage, getModels],
  );

  useEffect(() => {
    if (!activeProvider) {
      requestedProviderSigRef.current = "";
      setModels([]);
      return;
    }
    if (requestedProviderSigRef.current === providerSignature) {
      return;
    }
    void loadModels(activeProvider, providerSignature);
  }, [activeProvider, providerSignature, loadModels]);

  const selectionKey = `${chat.id}\0${chat.provider ?? ""}\0${chat.model ?? ""}`;
  const syncedSelectionRef = useRef(selectionKey);
  useEffect(() => {
    if (syncedSelectionRef.current === selectionKey) {
      return;
    }
    syncedSelectionRef.current = selectionKey;
    const currentProvider = ctxRef.current.getProvider();
    const currentSig = currentProvider ? getProviderSignature(chat.id, currentProvider) : "";
    if (requestedProviderSigRef.current !== currentSig) {
      abortController.current?.abort();
      abortController.current = null;
      requestedProviderSigRef.current = currentSig;
      setLoading(false);
    }
    setCurProvider(currentProvider);
    setCurModel(ctxRef.current.getModel());
  }, [chat.id, selectionKey]);

  useEffect(() => {
    return () => {
      abortController.current?.abort();
    };
  }, []);

  useEffect(() => {
    Mousetrap.bind("mod+shift+0", () => {
      setMenuModelOpen(false);
      setMenuProviderOpen(true);
    });
    return () => {
      Mousetrap.unbind("mod+shift+0");
    };
  }, []);

  useEffect(() => {
    Mousetrap.bind("mod+shift+1", () => {
      setMenuProviderOpen(false);
      setMenuModelOpen(true);
    });
    return () => {
      Mousetrap.unbind("mod+shift+1");
    };
  }, []);

  return (
    <div className="flex flex-start items-center -ml-1.5">
      <Menu open={menuProviderOpen} onOpenChange={(_, data) => setMenuProviderOpen(data.open)}>
        <MenuTrigger disableButtonEnhancement>
          <Button
            title={`${t("Common.Provider")}(Mod+Shift+0)`}
            size="small"
            appearance="transparent"
            iconPosition="after"
            className="justify-start focus-visible:ring-0 focus:right-0 border-none"
            style={{
              padding: "0 4px",
              border: 0,
              boxShadow: "none",
              minWidth: "8px",
            }}
            icon={<ChevronDownRegular className="w-3" style={{ marginBottom: -2 }} />}
          >
            {curProvider?.name || activeProvider?.name}
          </Button>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {providers.map((provider) => (
              <MenuItem
                key={provider.name}
                style={{
                  fontSize: 12,
                  paddingTop: 1,
                  paddingBottom: 1,
                  minHeight: 12,
                }}
                disabled={!provider.isReady}
                onClick={() => {
                  void loadModels(provider, getProviderSignature(chat.id, provider));
                }}
              >
                <div className="flex justify-start items-center gap-1 text-sm py-0.5">
                  <span>{provider.name}</span>
                  {curProvider?.name === provider.name && <span>✓</span>}
                </div>
              </MenuItem>
            ))}
          </MenuList>
        </MenuPopover>
      </Menu>
      <div className="text-gray-400">/</div>
      <Menu open={menuModelOpen} onOpenChange={(_, data) => setMenuModelOpen(data.open)}>
        <MenuTrigger disableButtonEnhancement>
          <Button
            title={`${t("Common.Model")}(Mod+Shift+1)`}
            style={{
              padding: "0 4px",
              border: 0,
              boxShadow: "none",
              minWidth: "10px",
            }}
            size="small"
            appearance="transparent"
            iconPosition="after"
            icon={<ChevronDownRegular className="w-3" />}
            className="flex justify-start items-center"
          >
            <div className="overflow-hidden text-ellipsis whitespace-nowrap">
              {loading ? (
                <div className="flex items-center gap-1">
                  <Spinner size={12} />
                  {t("Common.Loading")}
                </div>
              ) : (
                curModel?.label || curModel?.name
              )}
            </div>
          </Button>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            {models.length > MAX_MODELS && (
              <MenuItem disabled>
                <Field>
                  <Input
                    size="small"
                    placeholder={t("Common.Search")}
                    onInput={(e) => {
                      setQuery((e.target as HTMLInputElement).value);
                    }}
                  />
                </Field>
              </MenuItem>
            )}
            {models.length > 0 ? (
              filteredModels.map((model: IChatModelConfig) => (
                <MenuItem
                  key={model.name}
                  disabled={loading || !model.isReady}
                  style={{
                    paddingTop: 2,
                    paddingBottom: 2,
                    minHeight: 12,
                    maxWidth: 500,
                  }}
                  onClick={() => {
                    const providerName = curProvider?.name || activeProvider?.name;
                    setCurModel(model);
                    if (providerName) {
                      editStage(chat.id, {
                        provider: providerName,
                        model: model.name,
                      });
                    }
                  }}
                >
                  <div className="flex justify-start items-center gap-1 text-sm py-1">
                    <ToolStatusIndicator model={model} withTooltip />
                    <div className="-mt-[3px] overflow-x-hidden text-ellipsis whitespace-nowrap max-w-32 sm:max-w-64">
                      <span> {model.label || model.name}</span>
                      {curModel?.name === model.name && <span>✓</span>}
                    </div>
                  </div>
                </MenuItem>
              ))
            ) : (
              <MenuItem disabled>{t("Common.NoModels")}</MenuItem>
            )}
          </MenuList>
        </MenuPopover>
      </Menu>
    </div>
  );
}

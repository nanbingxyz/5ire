import {
  Button,
  Field,
  Input,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from '@fluentui/react-components';
import { ChevronDownRegular } from '@fluentui/react-icons';
import { ERROR_MODEL } from 'consts';
import useToast from 'hooks/useToast';
import { IChat, IChatContext } from 'intellichat/types';
import Mousetrap from 'mousetrap';
import { IChatModelConfig, IChatProviderConfig } from 'providers/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Spinner from 'renderer/components/Spinner';
import ToolStatusIndicator from 'renderer/components/ToolStatusIndicator';
import { captureException } from 'renderer/logging';
import useChatStore from 'stores/useChatStore';
import useProviderStore from 'stores/useProviderStore';

const MAX_MODELS = 15;

export default function ModelCtrl({
  chat,
  ctx,
}: {
  chat: IChat;
  ctx: IChatContext;
}) {
  const { t } = useTranslation();
  const editStage = useChatStore((state) => state.editStage);
  const { getAvailableProviders, getModels } = useProviderStore();
  const providers = useMemo(() => {
    return getAvailableProviders().filter((provider) => !provider.disabled);
  }, [getAvailableProviders]);
  const [query, setQuery] = useState('');
  const { notifyWarning } = useToast();
  // Show the same selection used for sending, even while a switch is pending.
  const curProvider = ctx.getProvider();
  const updateStates = useChatStore((state) => state.updateStates);
  const unavailable = useChatStore(
    (state) => state.states[chat.id]?.unavailableProvider === curProvider.name,
  );
  const curModel = unavailable ? undefined : ctx.getModel();
  const [models, setModels] = useState<IChatModelConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [menuModelOpen, setMenuModelOpen] = useState(false);
  const [menuProviderOpen, setMenuProviderOpen] = useState(false);
  const [request, setRequest] = useState<{
    chatId: string;
    provider: IChatProviderConfig;
    onUnavailable: () => void;
  }>();
  const pendingSave = useRef<{ chatId: string; write: Promise<void> } | null>(null);

  const filteredModels = useMemo(() => {
    return models
      .filter((model) => {
        if (query.trim() === '') {
          return true;
        }
        const searchTerm = query.toLowerCase();
        return (
          model.name.toLowerCase().includes(searchTerm) ||
          model.label?.toLowerCase().includes(searchTerm)
        );
      })
      .splice(0, MAX_MODELS);
  }, [query, models]);

  const saveSelection = useCallback(
    (provider: string, model: string) => {
      const save = editStage(chat.id, { provider, model });
      pendingSave.current = { chatId: chat.id, write: save };
      return save;
    },
    [chat.id, editStage],
  );

  // An earlier database write can update the chat during a user switch.
  // Only the pending choice should drive discovery until it finishes.
  const choice = request?.chatId === chat.id ? request : undefined;
  const storedProvider = choice ? undefined : chat.provider;
  const storedModel = choice ? undefined : chat.model;

  useEffect(() => {
    setRequest((current) => (current?.chatId === chat.id ? current : undefined));
  }, [chat.id]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const provider = choice?.provider ?? ctx.getProvider();
    if (!choice) setModels([]);
    setLoading(true);

    async function loadModels() {
      try {
        const available = await getModels(provider, { signal });
        if (signal.aborted) return;
        // Write errors are reported by the caller that started the save.
        const pending = pendingSave.current;
        if (pending?.chatId === chat.id) {
          await pending.write.catch(() => undefined);
        }
        if (signal.aborted) return;
        if (available.some((model) => model.name === ERROR_MODEL)) {
          choice?.onUnavailable();
          return;
        }
        const ready = available.filter((model) => model.isReady);
        if (ctx.getProvider()?.name === provider.name) {
          setModels(available);
          const savedName = ctx.getModel()?.name;
          const confirmed = ready.some((model) => model.name === savedName);
          updateStates(chat.id, {
            unavailableProvider: confirmed ? null : provider.name,
          });
          if (confirmed) return;
        }

        const preferred = ready.find((model) => model.isDefault) || ready[0];
        if (!preferred) {
          choice?.onUnavailable();
          return;
        }
        if (signal.aborted) return;
        await saveSelection(provider.name, preferred.name);
        if (
          !signal.aborted &&
          ctx.getProvider()?.name === provider.name &&
          ctx.getModel()?.name === preferred.name
        ) {
          updateStates(chat.id, { unavailableProvider: null });
        }
      } catch (err) {
        if (signal.aborted) return;
        captureException(err instanceof Error ? err : String(err));
        choice?.onUnavailable();
      } finally {
        if (!signal.aborted) setLoading(false);
        if (choice && !signal.aborted) {
          setRequest((current) => (current === choice ? undefined : current));
        }
      }
    }
    loadModels();
    return () => controller.abort();
  }, [chat.id, choice, storedProvider, storedModel, ctx, getModels, saveSelection, updateStates]);

  useEffect(() => {
    Mousetrap.bind('mod+shift+0', () => {
      setMenuModelOpen(false);
      setMenuProviderOpen(true);
    });
    return () => {
      Mousetrap.unbind('mod+shift+0');
    };
  }, [menuProviderOpen]);

  useEffect(() => {
    Mousetrap.bind('mod+shift+1', () => {
      setMenuProviderOpen(false);
      setMenuModelOpen(true);
    });
    return () => {
      Mousetrap.unbind('mod+shift+1');
    };
  }, [menuModelOpen]);

  return (
    <div className="flex flex-start items-center -ml-1.5">
      <Menu
        open={menuProviderOpen}
        onOpenChange={(_, data) => setMenuProviderOpen(data.open)}
      >
        <MenuTrigger disableButtonEnhancement>
          <Button
            title={`${t('Common.Provider')}(Mod+Shift+0)`}
            size="small"
            appearance="transparent"
            iconPosition="after"
            className="justify-start focus-visible:ring-0 focus:right-0 border-none"
            style={{
              padding: '0 4px',
              border: 0,
              boxShadow: 'none',
              minWidth: '8px',
            }}
            icon={
              <ChevronDownRegular
                className="w-3"
                style={{ marginBottom: -2 }}
              />
            }
          >
            {curProvider?.name}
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
                  setRequest({
                    chatId: chat.id,
                    provider,
                    onUnavailable: () =>
                      notifyWarning(`${provider.name} · ${t('Common.NoModels')}`),
                  });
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
      <Menu
        open={menuModelOpen}
        onOpenChange={(_, data) => setMenuModelOpen(data.open)}
      >
        <MenuTrigger disableButtonEnhancement>
          <Button
            title={`${t('Common.Model')}(Mod+Shift+1)`}
            style={{
              padding: '0 4px',
              border: 0,
              boxShadow: 'none',
              minWidth: '10px',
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
                  {t('Common.Loading')}
                </div>
              ) : (
                curModel?.label || curModel?.name || t('Common.NoModels')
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
                    placeholder={t('Common.Search')}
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
                    saveSelection(curProvider.name, model.name).catch(captureException);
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
              <MenuItem disabled>{t('Common.NoModels')}</MenuItem>
            )}
          </MenuList>
        </MenuPopover>
      </Menu>
    </div>
  );
}

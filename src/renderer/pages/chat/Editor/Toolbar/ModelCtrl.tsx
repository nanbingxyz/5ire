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
  const abortController = useRef<AbortController | null>(null);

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

  const loadModels = useCallback(
    async (provider: IChatProviderConfig, onUnavailable?: () => void) => {
      abortController.current?.abort();
      const controller = new AbortController();
      abortController.current = controller;
      const { signal } = controller;
      setLoading(true);
      try {
        const available = await getModels(provider, { signal });
        if (signal.aborted) return;

        // A failed lookup says nothing about the saved model's availability.
        if (available.some((model) => model.name === ERROR_MODEL)) {
          onUnavailable?.();
          return;
        }
        const ready = available.filter((model) => model.isReady);
        if (ctx.getProvider()?.name === provider.name) {
          setModels(available);
          const savedName = ctx.getModel()?.name;
          const confirmed = ready.some((model) => model.name === savedName);
          // Block stale names until the replacement is actually in the chat.
          updateStates(chat.id, {
            unavailableProvider: confirmed ? null : provider.name,
          });
          if (confirmed) return;
        }

        const preferred = ready.find((model) => model.isDefault) || ready[0];
        if (!preferred) {
          onUnavailable?.();
          return;
        }
        await editStage(chat.id, {
          provider: provider.name,
          model: preferred.name,
        });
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
        onUnavailable?.();
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [chat.id, ctx, editStage, getModels, updateStates],
  );

  useEffect(() => {
    setModels([]);
    loadModels(ctx.getProvider());
    return () => abortController.current?.abort();
  }, [chat.provider, chat.model, ctx, loadModels]);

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
                  loadModels(provider, () =>
                    notifyWarning(`${provider.name} · ${t('Common.NoModels')}`),
                  );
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
                    editStage(chat.id, {
                      provider: curProvider.name,
                      model: model.name,
                    }).catch(captureException);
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

import Debug from 'debug';
import { typeid } from 'typeid-js';
import { IUsage, IUsageStatistics } from 'types/usage';
import { date2unix } from 'utils/util';
import { create } from 'zustand';
import useProviderStore from './useProviderStore';

const debug = Debug('5ire:stores:useUsageStore');

export interface IUsageStore {
  create: (usage: Partial<IUsage>, modelName?: string) => Promise<IUsage>;
  statistics: (
    startDateUnix: number,
    endDateUnix: number,
  ) => Promise<IUsageStatistics[]>;
}
const { getAvailableModel } = useProviderStore.getState();
const getModelPrice = (
  providerName: string,
  modelName: string,
  type: 'input' | 'output',
) => {
  if (type === 'input') {
    return getAvailableModel(providerName, modelName).inputPrice;
  }
  return getAvailableModel(providerName, modelName).outputPrice;
};

const useUsageStore = create<IUsageStore>(() => ({
  create: async (usage: Partial<IUsage>, modelName?: string) => {
    const $usage = {
      ...usage,
      id: typeid('usg').toString(),
      createdAt: date2unix(new Date()),
    } as IUsage;
    const priceModelName = modelName || $usage.model;
    debug('Create a usage ', $usage);
    const ok = await window.electron.db.run(
      `INSERT INTO usages (id, provider,model, inputTokens, outputTokens, inputPrice, outputPrice,createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        $usage.id,
        $usage.provider,
        $usage.model,
        $usage.inputTokens,
        $usage.outputTokens,
        getModelPrice($usage.provider, priceModelName, 'input'),
        getModelPrice($usage.provider, priceModelName, 'output'),
        $usage.createdAt,
      ],
    );
    if (!ok) {
      throw new Error('Write the usage into database failed');
    }
    return $usage;
  },
  statistics: async (startDateUnix: number, endDateUnix: number) => {
    return (await window.electron.db.all(
      `
    SELECT
      provider,
      model,
      sum(inputTokens) inputTokens,
      sum(outputTokens) outputTokens,
      round(sum(CASE WHEN inputPrice IS NULL THEN 0 ELSE inputTokens * inputPrice / 1000 END), 4) AS inputCost,
      round(sum(CASE WHEN outputPrice IS NULL THEN 0 ELSE outputTokens * outputPrice / 1000 END), 4) AS outputCost,
      sum(CASE WHEN inputPrice IS NULL THEN inputTokens ELSE 0 END) AS unpricedInputTokens,
      sum(CASE WHEN outputPrice IS NULL THEN outputTokens ELSE 0 END) AS unpricedOutputTokens
    FROM
      usages
    WHERE
      createdAt >= ? AND createdAt <= ?
    GROUP BY
      provider, model`,
      [startDateUnix, endDateUnix],
    )) as IUsageStatistics[];
  },
}));

export default useUsageStore;

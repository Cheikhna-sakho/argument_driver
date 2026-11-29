import type { EvalReferenceDto } from '@app/shared';
import API from '@/config/apiClient';
import { getApiRouteSetterAndBaseURI } from './utils/getApiRouteSetterAndBaseURI';

const [, setRoute] = getApiRouteSetterAndBaseURI('/evals');

/** Last complete eval run, or null when there is none yet. */
export const getEvalReference = async () => {
  const { reference } = await API.get<{ reference: EvalReferenceDto | null }>(setRoute('reference'));
  return reference;
};

const evalsApi = {
  getReference: getEvalReference,
};

export default evalsApi;

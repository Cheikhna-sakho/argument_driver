import type { ModuleSummaryDto } from '@app/shared';
import API from '@/config/apiClient';
import { getApiRouteSetterAndBaseURI } from './utils/getApiRouteSetterAndBaseURI';

const [, setRoute] = getApiRouteSetterAndBaseURI('/modules');

export const getCurrentModule = () => API.get<ModuleSummaryDto>(setRoute('current'));

const modulesApi = {
  getCurrent: getCurrentModule,
};

export default modulesApi;

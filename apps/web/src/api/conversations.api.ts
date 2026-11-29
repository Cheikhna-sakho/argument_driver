import type { ConversationDto, PostMessageBody, TurnResponseDto } from '@app/shared';
import API from '@/config/apiClient';
import { getApiRouteSetterAndBaseURI } from './utils/getApiRouteSetterAndBaseURI';

const [baseURI, setRoute] = getApiRouteSetterAndBaseURI('/conversations');

export const createConversation = () => API.post<ConversationDto>(baseURI);

export const getConversation = (id: string) => API.get<ConversationDto>(setRoute(id));

/** One turn: the person's message in, the examiner's answer and the updated conversation out. */
export const postMessage = (id: string, body: PostMessageBody) =>
  API.post<TurnResponseDto>(setRoute(`${id}/messages`), body);

const conversationsApi = {
  create: createConversation,
  getOne: getConversation,
  postMessage,
};

export default conversationsApi;

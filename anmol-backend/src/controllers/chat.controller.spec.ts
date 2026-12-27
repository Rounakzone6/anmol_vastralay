import { ChatController } from './chat.controller';
import { ChatbotService } from '@backend/services/chatbot.service';

jest.mock('@backend/services/auth.service', () => ({AuthService: class {}}));
jest.mock('@backend/services/product.service', () => ({ProductService: class {}}));

it('uses the signed-in user ID even when a Google customer has no phone', async () => {
  const chat = {processMessage: jest.fn().mockResolvedValue('OK')};
  const auth = {getUserFromToken: jest.fn().mockResolvedValue({id:'customer', phone:null})};
  const controller = new ChatController(chat as never, auth as never);
  const request = {headers:{authorization:'Bearer example'}} as never;
  await controller.handleMessage({messages:[{role:'user',parts:[{text:'Find'},{text:'order'}]}]}, request);
  expect(chat.processMessage).toHaveBeenCalledWith({userId:'customer'}, 'Find\norder');
  await expect(controller.handleMessage({messages:[{role:'assistant',text:'test'}]},request)).rejects.toThrow('user message');
});

function mockChat(name:string) {
  const user = { findMany: jest.fn() };
  const order = { findUnique: jest.fn().mockResolvedValue({status:'SHIPPED', totalAmount:10, items:[]}) };
  const product = {list: jest.fn().mockResolvedValue({items:[{name:'Shirt',netPrice:100,sellingPrice:75}]})};
  const bot = new ChatbotService({get:()=>undefined} as never, {user,$primary:()=>({order})} as never, product as never);
  const sendMessage = jest.fn()
    .mockResolvedValueOnce({response:{functionCalls:()=>[{name,args:{orderId:'order'}}]}})
    .mockResolvedValueOnce({response:{text:()=>'reply'}});
  Object.assign(bot, {model:{startChat:()=>({sendMessage})}});
  return {bot,user,order,sendMessage};
}

it('limits order queries to the authenticated customer and skips guest lookups', async ()=>{
  const signedIn = mockChat('checkOrderStatus');
  await signedIn.bot.processMessage({userId:'customer'},'order');
  expect(signedIn.order.findUnique).toHaveBeenCalledWith(expect.objectContaining({where:{id:'order',userId:'customer'}}));
  const guest = mockChat('checkOrderStatus');
  await guest.bot.processMessage({userId:null},'order');
  expect(guest.order.findUnique).not.toHaveBeenCalled();
});

it('uses selling price for chatbot product quotes',async()=>{
  const {bot,sendMessage}=mockChat('getLatestCollection');
  await bot.processMessage({userId:null},'show shirts');
  expect(sendMessage.mock.calls[1][0][0].functionResponse.response.products).toEqual([{name:'Shirt',price:75}]);
});

it('matches only unambiguous verified WhatsApp phone numbers',async()=>{
  const {bot,user}=mockChat('checkOrderStatus');
  expect(await bot.findWhatsappUser('1234')).toBeNull();
  expect(user.findMany).not.toHaveBeenCalled();
  user.findMany.mockResolvedValue([{id:'first'},{id:'second'}]);
  expect(await bot.findWhatsappUser('whatsapp:+919000000000')).toBeNull();
  expect(user.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{phoneVerified:true,phone:{in:['919000000000','+919000000000','9000000000']}}}));
});

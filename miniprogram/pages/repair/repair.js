const api=require('../../services/api.js');
const auth=require('../../services/auth.js');
Page({
  data:{items:[],pending:0,page:1,more:false,selected:'',canWrite:false,busy:false,loading:false,error:'',mini:{}},
  onLoad(query){
    this.message=/^[1-9]\d{0,15}$/.test(query.message||'')?query.message:null;
    this.setData({selected:/^[1-9]\d{0,15}$/.test(query.id||'')?query.id:''});
  },
  onShow(){
    if(!auth.requireLogin())return;
    if(!auth.canRepair()){this.setData({items:[],mini:{},error:'当前账号没有维修工单权限'});return;}
    this.session=auth.getToken();
    this.setData({canWrite:auth.canRepair(undefined,true)});
    this.load();
  },
  onHide(){this.serial=(this.serial||0)+1;this.setData({items:[],mini:{},pending:0});},
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh());},
  async load(){
    if(!this.session||this.session!==auth.getToken())return;
    const serial=this.serial=(this.serial||0)+1;
    const {selected,page}=this.data;
    this.setData({loading:true,error:''});
    try{
      const [inbox,status]=await Promise.all([api.repairInbox(selected,page),api.repairMini()]);
      if(serial!==this.serial)return;
      const items=inbox.data.items.map(o=>({id:o.id,equipment:o.equipment,location:o.location,description:o.description,
        urgent:o.priority==='urgent',done:!!o.closed_at,mine:!o.closed_at&&o.targets.some(t=>t.mine&&!t.accepted_at)}));
      if(selected&&items.length&&this.message&&this.data.canWrite){
        const id=this.message;this.message=null;
        api.readMessages({source:'repair',id,order:selected}).catch(e=>{if(!e.staleSession)wx.showToast({title:'已读同步失败',icon:'none'});});
      }
      this.setData({items,mini:status.data,pending:inbox.data.pending,more:!selected&&inbox.data.total>page*30});
    }catch(e){if(serial===this.serial&&!e.staleSession)this.setData({items:[],mini:{},error:e.message});}
    finally{if(serial===this.serial)this.setData({loading:false});}
  },
  inbox(){this.setData({selected:'',page:1});this.load();},
  turn(e){this.setData({page:Math.max(1,this.data.page+Number(e.currentTarget.dataset.step))});this.load();},
  async run(action,message){
    if(this.data.busy||!this.data.canWrite||this.session!==auth.getToken())return;
    this.setData({busy:true});
    try{
      await action();
      if(this.session!==auth.getToken())return;
      wx.showToast({title:message,icon:'none'});
      this.setData({page:1});await this.load();
    }catch(e){
      if(!e.staleSession)wx.showModal({title:'操作未完成',content:e.message||'请检查微信通知权限后重试',showCancel:false});
    }finally{this.setData({busy:false});}
  },
  accept(e){this.run(()=>api.repairAccept(e.currentTarget.dataset.id),'已接单');},
  remove(){this.run(()=>api.repairSubscribe({remove:true}),'已解除本账号订阅绑定');},
  subscribe(){
    const templateId=this.data.mini.templateId,session=this.session;
    if(!templateId||this.data.mini.ready)return;
    this.run(async()=>{
      const result=await new Promise((resolve,reject)=>wx.requestSubscribeMessage({tmplIds:[templateId],success:resolve,fail:reject}));
      if(result[templateId]!=='accept')throw Error('未同意订阅，本次不会开启提醒');
      const login=await new Promise((resolve,reject)=>wx.login({success:resolve,fail:reject}));
      if(!login.code||auth.getToken()!==session)throw Error('登录已变更，请重试');
      await api.repairSubscribe({code:login.code,templateId,accepted:true});
    },'已订阅下一张维修工单');
  }
});

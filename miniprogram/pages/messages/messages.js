const api=require('../../services/api.js');
const auth=require('../../services/auth.js');
const titles={assigned:'新维修工单',accepted:'已接单',finished:'已完工',access_updated:'账号权限更新',role_updated:'角色权限更新'};
Page({
  data:{items:[],unread:0,onlyNew:false,more:false,error:'',loading:false,busy:false,canMark:false},
  onShow(){
    if(!auth.requireLogin())return;
    this.session=auth.getToken();
    this.load();
  },
  onHide(){
    this.seq++;this.session=null;
    this.setData({items:[],unread:0,more:false,busy:false,canMark:false});
  },
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh());},
  onReachBottom(){if(this.data.more&&!this.data.loading)this.load(true);},
  async load(append=false){
    if(!this.session||this.session!==auth.getToken())return;
    const seq=this.seq=(this.seq||0)+1;
    this.setData({loading:true,error:''});
    try{
      const {data}=await api.messages({unread:this.data.onlyNew?'1':'0',...(append?this.next:{})});
      if(seq!==this.seq)return;
      this.next=data.next;
      if(!append){
        this.through={};
        if(data.systemId)this.through.system=data.systemId;
        if(data.canMarkRepair&&data.notice)this.through.repair=data.notice.id;
      }
      const items=data.items.map(m=>({...m,key:m.source+m.id,title:titles[m.event_kind],
        stamp:new Date(Date.parse(m.created_at.replace(' ','T')+'Z')+28800000).toISOString().slice(5,16).replace('T',' ')}));
      this.setData({items:append?this.data.items.concat(items):items,unread:data.unread,more:data.more,canMark:!!Object.keys(this.through).length});
    }catch(e){if(seq===this.seq&&!e.staleSession)this.setData({error:e.message,items:[],more:false,canMark:false});}
    finally{if(seq===this.seq)this.setData({loading:false});}
  },
  select(e){
    if(this.data.busy)return;
    this.setData({onlyNew:e.currentTarget.dataset.tab==='new',items:[]});this.load();
  },
  visit(e){
    if(this.session!==auth.getToken()||this.data.busy)return;
    const item=this.data.items[e.currentTarget.dataset.index];
    if(!item)return;
    if(item.source==='repair'&&!auth.canRepair()){
      wx.showToast({title:'请在网页或 App 查看该工单',icon:'none'});
      return;
    }
    if(item.source==='repair')wx.navigateTo({url:'/pages/repair/repair?id='+item.order_id+'&message='+item.id});
    else if(!item.read_at)this.mark({source:item.source,id:item.id});
  },
  allRead(){if(this.data.canMark)this.mark({through:this.through});},
  async mark(body){
    if(this.session!==auth.getToken()||this.data.busy||this.data.loading)return;
    const session=this.session;
    this.setData({busy:true});
    try{await api.readMessages(body);if(session===this.session)await this.load();}
    catch(e){if(!e.staleSession)wx.showToast({title:e.message,icon:'none'});}
    finally{if(session===this.session)this.setData({busy:false});}
  }
});

from rest_framework import generics, permissions
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.views import TokenObtainPairView
from .models import User
from .serializers import UserSerializer, RegisterSerializer


# Create your views here.
# 用户注册视图类，继承自CreateAPIView，用于处理用户注册请求
class RegisterView(generics.CreateAPIView):
    # 指定查询集为所有用户对象，表示该视图可以访问所有用户数据
    queryset = User.objects.all()
    # 设置权限类为AllowAny，表示任何用户都可以访问此视图，无需认证
    permission_classes = (permissions.AllowAny,)
    # 指定使用的序列化器为RegisterSerializer，用于验证和序列化请求数据
    serializer_class = RegisterSerializer


class LoginView(TokenObtainPairView):
    """
    自定义登录视图类，继承自TokenObtainPairView
    用于处理用户登录并返回JWT令牌对
    """

    permission_classes = (permissions.AllowAny,)


class MeView(RetrieveUpdateAPIView):
    # 权限类设置，只有认证用户才能访问此视图
    permission_classes = (IsAuthenticated,)
    # 指定使用的序列化器类
    serializer_class = UserSerializer

    def get_object(self):
        # 重写获取对象的方法，返回当前请求用户
        return self.request.user

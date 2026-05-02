from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    """
    用户序列化器类，用于将User模型实例转换为JSON格式数据。
    继承自serializers.ModelSerializer，提供了便捷的模型序列化功能。
    """

    class Meta:
        model = User  # 指定要序列化的模型为User
        fields = (
            "id",
            "username",
            "email",
            "phone",
            "bio",
            "avatar",
        )  # 指定需要序列化的字段
        read_only_fields = (
            "id",
        )  # 指定只读字段，这些字段只能读取，不能通过序列化器修改

    avatar = serializers.URLField(required=False, allow_null=True, allow_blank=True)


class RegisterSerializer(serializers.ModelSerializer):
    """
    用户注册序列化器
    继承自ModelSerializer，用于处理用户注册相关的数据序列化和反序列化
    """

    password = serializers.CharField(
        write_only=True, required=True, validators=[validate_password]
    )

    # 密码字段，设置为只写，必填，并添加密码验证器
    class Meta:
        """
        定义序列化器的元数据
        指定关联的模型和需要序列化的字段
        """

        model = User
        fields = ("id", "username", "email", "password")
        read_only_fields = ("id",)

        # 指定模型为User，包含id、username、email和password字段
        # id字段设置为只读，因为它是自动生成的

    def create(self, validated_data):
        """
        创建用户的方法
        接收验证后的数据，创建并返回一个新的用户实例
        """
        password = validated_data.pop("password")
        # 从验证数据中提取密码，因为create_user方法需要单独处理密码
        user = User.objects.create_user(password=password, **validated_data)
        # 使用create_user方法创建用户，确保密码被正确处理
        return user
